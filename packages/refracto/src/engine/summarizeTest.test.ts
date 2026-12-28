import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { TEST_LIMITS } from "../contracts/testRecord.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { readSiteFile } from "./siteServer.ts"
import { summarizeTest, type TestedStory } from "./summarizeTest.ts"
import type { RecordedCall, RecordedError, RecordedTest } from "./testRecorder.ts"

const nothing = async () => null
const nowhere = { storyId: "dialog--open", file: null, readSource: nothing, readSiteFile: nothing }
const passed: TestedStory = { ...nowhere, hasFailed: false }
const failed: TestedStory = { ...nowhere, hasFailed: true }

const step = (id: string, changes: Partial<RecordedCall> = {}): RecordedCall => ({
  id,
  parentId: null,
  method: "step",
  path: [],
  args: [id],
  isStep: true,
  durationMs: 4.6,
  failedCallId: null,
  ...changes
})

const recorded = (calls: RecordedCall[], changes: Partial<RecordedTest> = {}): RecordedTest => ({
  renderMs: 12.4,
  durationMs: 34.5,
  hasEnded: true,
  calls,
  error: null,
  code: "",
  ...changes
})

const error = (changes: Partial<RecordedError> = {}): RecordedError => ({
  callId: null,
  name: "Error",
  message: "No",
  stack: "Error: No",
  expected: null,
  received: null,
  ...changes
})

it("leaves out what only prepares a step", async () => {
  const query = step("query", { method: "getByRole", args: ["button"], isStep: false })
  const matcher = step("matcher", { method: "objectContaining", path: ["expect"] })

  expect(await summarizeTest(recorded([query, matcher, step("Send")]), passed)).toEqual({
    renderMs: 12,
    durationMs: 35,
    steps: [{ name: "Send", status: "passed", durationMs: 5 }]
  })
})

it("says when the test was still running, also when every step has passed", async () => {
  const waiting = recorded([step("Send")], { hasEnded: false })

  expect(await summarizeTest(waiting, failed)).toMatchObject({ steps: [{ status: "passed" }], isUnfinished: true })
  expect(await summarizeTest(recorded([step("Send")]), failed)).not.toHaveProperty("isUnfinished")
})

it("doesn't blame a step whose error the test expected", async () => {
  const calls = [step("Fail on purpose", { failedCallId: "Fail on purpose" }), step("Send")]
  const { steps } = await summarizeTest(recorded(calls), passed)

  expect(steps.map(({ status }) => status)).toEqual(["passed", "passed"])
})

it("blames only the steps that the error went through", async () => {
  const calls = [
    step("Fail on purpose", { failedCallId: "Fail on purpose" }),
    step("Send", { failedCallId: "Click" }),
    step("Click", { parentId: "Send", failedCallId: "Click" })
  ]

  const { steps } = await summarizeTest(recorded(calls, { error: error({ callId: "Click" }) }), failed)

  expect(steps.map(({ depth = 0, name, status }) => [depth, name, status])).toEqual([
    [0, "Fail on purpose", "passed"],
    [0, "Send", "failed"],
    [1, "Click", "failed"]
  ])
})

it("leaves out steps that passed first, and never the one that failed", async () => {
  const many = Array.from({ length: 500 }, (_value, index) => step(`Item ${index}`))
  const broken = step("Broken", { failedCallId: "Broken" })
  const test = recorded([broken, ...many], { error: error({ callId: "Broken" }) })
  const { leftOut, steps } = await summarizeTest(test, failed)

  expect(steps).toHaveLength(TEST_LIMITS.steps)
  expect(steps[0]).toMatchObject({ name: "Broken", status: "failed" })
  expect(leftOut).toBe(301)
})

it("keeps every text within its limit, on one line and without color codes", async () => {
  const long = "a".repeat(5000)
  const place = `    at ${long} (http://127.0.0.1/${long}.js:1:1)`

  const { failure, steps } = await summarizeTest(
    recorded([step("Send", { args: [`\u001B[31mSend\u001B[39m\n${long}`] })], {
      error: error({
        name: long,
        expected: `\u001B[32m${long}`,
        received: long,
        stack: Array.from({ length: 30 }, () => place).join("\n")
      })
    }),
    failed
  )

  expect(steps[0]?.name).toMatch(/^Send a+…$/)
  expect(steps[0]?.name).toHaveLength(TEST_LIMITS.name)
  expect(failure?.error).toHaveLength(TEST_LIMITS.name)
  expect(failure?.expected).toHaveLength(TEST_LIMITS.value)
  expect(failure?.received).toHaveLength(TEST_LIMITS.value)
  expect(failure?.stack).toHaveLength(TEST_LIMITS.stackLines)
  expect(failure?.stack.every((line) => line.length === TEST_LIMITS.stackLine)).toBe(true)
})

it.each([
  [
    "Expected the element to have text content:\n  \u001B[32mSuccess\u001B[39m\nReceived:\n  \u001B[31mFailed\u001B[39m",
    "Success",
    "Failed"
  ],
  [
    "expect(element).toHaveClass()\n\nExpected the element to have class:\n  a\n  b\nReceived:\n  c\n\nIgnored nodes: script",
    "a\n  b",
    "c"
  ],
  ["Unable to find a button", null, null]
])("reads what a check expected from its message", async (message, expected, received) => {
  const { failure } = await summarizeTest(recorded([], { error: error({ message }) }), failed)

  expect(failure).toMatchObject({ expected, received })
})

it("finds the line in the story's file, and doesn't need the file", async () => {
  const folder = await createTemporaryFolder()
  const code = "async()=>{await e(1).toBe(2)}"
  await writeFile(path.join(folder, "story.js"), `const a=${code}`)
  await writeFile(
    path.join(folder, "Dialog.stories.tsx"),
    "export const Open = {\n  play: async () => {\n    await expect(1).toBe(2)\n  }\n}\n"
  )
  const test = recorded([], { code, error: error({ stack: "Error\n    at play (http://127.0.0.1/story.js:1:30)" }) })
  const readFrom = (file: string) => readSiteFile(folder, file)
  const story = { ...failed, readSource: readFrom, readSiteFile: readFrom, file: "Dialog.stories.tsx" }

  expect((await summarizeTest(test, story)).failure).toMatchObject({
    line: 3,
    stack: ["at play (Dialog.stories.tsx:3)"]
  })
  expect((await summarizeTest(test, { ...story, file: "Moved.stories.tsx" })).failure).toMatchObject({
    line: null,
    stack: ["at play (story.js:1:30)"]
  })
})
