import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, expect, it } from "vite-plus/test"
import { pnpm } from "../adapters/pnpm.ts"
import { vite } from "../adapters/vite.ts"
import { createRunBinary } from "../cli/processes.ts"
import type { RunRecord, StoryOutcome } from "../contracts/runRecord.ts"
import type { TestRecord } from "../contracts/testRecord.ts"
import { createProject, outcomeOf } from "../fixtures/fakeProject.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { toRecordedFailure } from "./knownFailures.ts"

const STORIES = "src/fixtures/testStorybook"
const projectDir = path.join(import.meta.dirname, "..", "..")
let build = ""

// Only a real Storybook reports steps the way Storybook does.
beforeAll(async () => {
  build = await mkdtemp(path.join(tmpdir(), "refracto-storybook-"))
  const run = createRunBinary(pnpm(), projectDir)
  await vite().build({
    projectDir,
    outputDir: build,
    run: (binary, args) => run(binary, [...args, "--config-dir", STORIES])
  })
}, 180_000)

afterAll(() => rm(build, { recursive: true, force: true, maxRetries: 5 }))

/** Copies the Storybook with only the stories that `change` keeps. */
async function changeIndex(change: (entry: { id: string; tags: string[] }) => object | null): Promise<string> {
  const copy = await createTemporaryFolder()
  await cp(build, copy, { recursive: true })
  const file = path.join(copy, "index.json")
  const { entries, ...index } = JSON.parse(await readFile(file, "utf8"))

  const kept = Object.keys(entries).flatMap((id) => {
    const entry = change(entries[id])

    return entry ? [[id, entry]] : []
  })

  await writeFile(file, JSON.stringify({ ...index, entries: Object.fromEntries(kept) }))

  return copy
}

const isEndless = (id: string) => id.endsWith("--never-finishes")

let recorded: Promise<RunRecord> | undefined

/** Runs every test that ends, once for this whole file. */
function runTests(): Promise<RunRecord> {
  recorded ??= (async () => {
    const project = await createProject()

    return project.run(await changeIndex((entry) => (isEndless(entry.id) ? null : entry)), { projectDir })
  })()

  return recorded
}

function testOf(outcome: StoryOutcome | undefined): TestRecord | undefined {
  return outcome && "test" in outcome ? outcome.test : undefined
}

const SIGNS = { passed: "+", failed: "x", skipped: "-" }

/** Writes the steps as lines, indented like the test. */
const outline = (test: TestRecord | undefined) =>
  test?.steps.map(({ depth = 0, name, status }) => `${"  ".repeat(depth)}${SIGNS[status]} ${name}`)

it("lists each step of a test", async () => {
  const run = await runTests()
  const stepsOf = (id: string) => outline(testOf(outcomeOf(run, `dialog--${id}/default`)))

  expect(stepsOf("no-test")).toBeUndefined()
  expect(stepsOf("interactions")).toEqual([
    "+ Type “Ada”",
    "+ Click “Submit form”",
    "+ Wait for “Sent”",
    "+ Expect “Sent”",
    "+ Expect not “Failed”",
    "+ Expect the button to be visible",
    "+ Send “keyDown” to “Sent”",
    "+ Press Tab"
  ])
  expect(stepsOf("nested-steps")).toEqual([
    "+ Send the form",
    "  + Fill it in",
    "    + Type “Ada”",
    "  + Submit it",
    "    + Click the button",
    "+ Check the heading",
    "  + Expect “Sent”"
  ])
  expect(stepsOf("repeated-steps")).toEqual(
    ["a", "b", "c"].flatMap((letter) => ["+ Type a letter", `  + Type “${letter}”`])
  )
  expect(stepsOf("mounts-itself")).toEqual(["+ Check the heading", "  + Expect the heading to be visible"])
  expect(stepsOf("late-click")).toEqual([])
})

it("measures the steps, the render, and the whole test", async () => {
  const test = testOf(outcomeOf(await runTests(), "dialog--nested-steps/default"))
  const [send, , , submit] = test?.steps ?? []

  // The step waits for 100 ms.
  expect(submit?.durationMs).toBeGreaterThanOrEqual(95)
  expect(send?.durationMs).toBeGreaterThanOrEqual(submit?.durationMs ?? Infinity)
  expect(test?.durationMs).toBeGreaterThanOrEqual(send?.durationMs ?? Infinity)
  expect(test?.renderMs).toBeGreaterThan(0)
  expect(test).not.toHaveProperty("failure")
})

it("keeps the last steps when there are hundreds", async () => {
  const test = testOf(outcomeOf(await runTests(), "dialog--hundreds-of-steps/default"))

  expect(test?.leftOut).toBe(600)
  expect(test?.steps).toHaveLength(200)
  expect(outline(test)?.slice(-2)).toEqual(["+ Check 399", "  + Expect the heading to be visible"])
})

it("says which step failed, why, where, and what never ran", async () => {
  const run = await runTests()
  const source = (await readFile(path.join(projectDir, STORIES, "Dialog.stories.tsx"), "utf8")).split("\n")

  const describeFailure = (id: string) => {
    const test = testOf(outcomeOf(run, `dialog--${id}/default`))
    const { line, stack, ...failure } = test?.failure ?? {}

    return { steps: outline(test), code: source[(line ?? 0) - 1]?.trim(), ...failure, place: stack?.[0] }
  }

  const lineOf = (code: string) =>
    `${STORIES}/Dialog.stories.tsx:${source.findIndex((line) => line.includes(code)) + 1}`

  expect(describeFailure("failed-check")).toEqual({
    steps: ["+ Click “Name”", "x Expect “Success”", "- Check the toast", "  - Wait (for it)", "- Reset the form"],
    error: "AssertionError",
    expected: "Success",
    received: "Submit form?",
    code: 'await expect(canvas.getByRole("heading").textContent).toBe("Success")',
    place: `at play (${lineOf('.toBe("Success")')})`
  })
  expect(describeFailure("failed-in-step")).toMatchObject({
    steps: [
      "x Open the dialog",
      "  + Click “Name”",
      "  x Look for the button",
      "    x Find “Send”",
      "  - Close it",
      "- Reset the form"
    ],
    error: "TestingLibraryElementError",
    code: 'await userEvent.click(canvas.getByRole("button", { name: "Send" }))'
  })
  expect(describeFailure("failed-wait")).toMatchObject({
    steps: ["x Expect “Success”"],
    expected: "Success",
    received: "Submit form?",
    place: expect.stringContaining(lineOf('.toHaveTextContent("Success")'))
  })
  expect(describeFailure("throws-outside-steps")).toMatchObject({
    steps: ["+ Open the dialog"],
    error: "Error",
    expected: null,
    received: null,
    code: 'throw new Error("The server is missing.")'
  })
})

it("says what a test that never ends was waiting for", async () => {
  const project = await createProject()

  const run = await project.run(await changeIndex((entry) => (isEndless(entry.id) ? entry : null)), {
    projectDir,
    timeoutMs: 3000
  })

  const outcome = outcomeOf(run, "dialog--never-finishes/default")

  expect(outcome).toMatchObject({ status: "failed", reason: "timeout" })
  expect(outline(testOf(outcome))).toEqual(["+ Open the dialog", "x Wait for the server"])
})

it("changes nothing about how a story looks or fails", async () => {
  const project = await createProject()

  const plain = await project.run(
    // Without this tag, Refracto doesn't know that there is a test, so it doesn't listen.
    await changeIndex(({ tags, ...entry }) =>
      isEndless(entry.id) ? null : { ...entry, tags: tags.filter((tag) => tag !== "play-fn") }
    )
  )

  const run = await runTests()

  const describe = ({ results }: RunRecord) =>
    results.map(({ key, outcome }) => {
      if (outcome.status === "captured") {
        return [key, outcome.visual.image]
      }

      return outcome.status === "failed" ? [key, outcome.image, toRecordedFailure(outcome)] : [key]
    })

  expect(describe(run)).toEqual(describe(plain))
  expect(plain.results.filter(({ outcome }) => testOf(outcome))).toEqual([])
})
