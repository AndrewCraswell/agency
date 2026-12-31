import { PassThrough } from "node:stream"
import { setTimeout } from "node:timers/promises"
import { stripVTControlCharacters } from "node:util"
import type { RunRecord, StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { newStory, unstable, upgradedRun } from "@better-apps/refracto/fixtures/newStories"
import { contrast, createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { readGitDetails } from "@better-apps/refracto/project/processes"
import { beforeEach, expect, it, onTestFinished, vi } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"
import { otherTerminals } from "./fixtures/terminals.ts"
import { review } from "./review.ts"
import { openKeyboard, type Keyboard } from "./terminal/keyboard.ts"
import { readSize, readTerminal } from "./terminal/readTerminal.ts"

// Tests have no keyboard and no terminal, and starting git takes seconds on a busy machine. The saved files are real.
vi.mock("./terminal/keyboard.ts", { spy: true })

vi.mock("./terminal/readTerminal.ts", { spy: true })

vi.mock("@better-apps/refracto/project/processes", { spy: true })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(readTerminal).mockResolvedValue(otherTerminals.noColor)
  vi.mocked(readSize).mockReturnValue(otherTerminals.noColor)
  const { stdin, stdout } = process
  const before = { stdin: stdin.isTTY, stdout: stdout.isTTY }
  stdin.isTTY = true
  stdout.isTTY = true
  onTestFinished(() => {
    stdin.isTTY = before.stdin
    stdout.isTTY = before.stdout
  })
})

const CLOSE_SCREEN = "\u001B[?1049l"

/** Starts a review in a project with this run, and presses these keys. */
async function reviewRun(run: RunRecord, keys: string, branch = run.branch, open?: () => Keyboard) {
  const project = await createRunProject(run)
  await project.saveBaselines(
    Object.fromEntries(run.results.flatMap(({ key, baseline }) => (baseline ? [[key, baseline]] : [])))
  )
  vi.mocked(readGitDetails).mockResolvedValue({ branch, commit: run.commit, title: null, author: null })
  const startFolder = process.cwd()
  process.chdir(project.directory)
  onTestFinished(() => process.chdir(startFolder))

  const pressed = keys.split(" ")

  const read = async () => {
    const key = pressed.shift()

    if (key === undefined) {
      throw new Error("The review asks for more keys than this test presses.")
    }

    return key
  }

  vi.mocked(openKeyboard).mockImplementation(
    open ?? (() => ({ read, startOver: vi.fn<() => void>(), close: vi.fn<() => void>() }))
  )
  const write = vi.spyOn(process.stdout, "write").mockReturnValue(true)
  onTestFinished(() => write.mockRestore())
  const code = await review({})
  const output = write.mock.calls.map(([text]) => String(text))
  const closed = output.findIndex((text) => text.includes(CLOSE_SCREEN))

  return {
    code,
    baselines: await project.readBaselines(),
    results: (await project.loadLatestRun())?.results,
    screens: output.slice(1, Math.max(1, closed)).map(stripVTControlCharacters),
    end: stripVTControlCharacters(output.slice(closed + 1).join(""))
  }
}

/** A story that looks the same as before, but has a new accessibility issue. */
function storyWithIssue(mode: string, violation = contrast): StoryResult {
  return createResult({
    key: `button/${mode}`,
    storyId: "button",
    mode,
    outcome: {
      status: "captured",
      content: null,
      visual: { status: "unchanged", image: "old", unstable: false },
      accessibility: { status: "checked", reused: false, strict: false, violations: [{ ...violation, isNew: true }] }
    }
  })
}

function withoutIssues(result: StoryResult): StoryResult {
  const { outcome } = result

  return outcome.status === "captured"
    ? { ...result, outcome: { ...outcome, accessibility: { status: "off" } } }
    : result
}

it("asks about the image of a story, then whether to ignore its issue and why", async () => {
  const { code, baselines, results, screens, end } = await reviewRun(createRun([newStory("button")]), "a i 2")

  expect(screens).toEqual([
    expect.stringContaining("[A] Approve"),
    expect.stringContaining("[I] Ignore"),
    expect.stringContaining("[1] Fix is planned  [2] Not a real issue  [3] Only used in Storybook")
  ])
  expect(baselines).toEqual({ "button/default": { image: "image-of-button", violations: { "color-contrast": 2 } } })
  expect(results).toMatchObject([{ ignoreReasons: { "color-contrast": "Not a real issue" } }])
  expect(end).toMatch(/Everything is reviewed[^]*Approved 1 picture[^]*issues of button +Not a real issue/)
  expect(code).toBe(0)
})

it("asks once about the issues that a story has in several modes", async () => {
  const label: Violation = { ...contrast, rule: "label", help: "Fields must have a label" }
  const run = createRun([storyWithIssue("desktop"), storyWithIssue("dark"), storyWithIssue("phone", label)])
  const { code, results, screens } = await reviewRun(run, "i 1")

  expect(screens[0]).toMatch(/1 of 1[^]*button +2 new issues\n +dark, desktop, phone/)
  expect(results?.map(({ ignoreReasons }) => ignoreReasons)).toEqual([
    { "color-contrast": "Fix is planned" },
    { "color-contrast": "Fix is planned" },
    { label: "Fix is planned" }
  ])
  expect(code).toBe(0)
})

it("shows the issues that don't fit before anyone ignores them", async () => {
  vi.mocked(readSize).mockReturnValue({ columns: 100, rows: 10 })
  const label: Violation = { ...contrast, rule: "label", help: "Fields must have a label" }
  const run = createRun([storyWithIssue("desktop"), storyWithIssue("phone", label)])
  const { screens } = await reviewRun(run, "down down up q")

  expect(screens.map((screen) => /\] (\d (?:before|more))/.exec(screen)?.[1])).toEqual(["1 more", "1 before", "1 more"])
  expect(screens[0]).not.toContain(label.help)
  expect(screens[1]).toContain(label.help)
})

it("doesn't approve a picture for a key that was pressed before it appeared", async () => {
  const { openKeyboard: open } =
    await vi.importActual<typeof import("./terminal/keyboard.ts")>("./terminal/keyboard.ts")

  const input = Object.assign(new PassThrough(), { setRawMode: vi.fn<(isRaw: boolean) => void>() })
  const write = vi.spyOn(process.stdout, "write")
  const run = createRun(["button", "card", "dialog"].map((name) => withoutIssues(newStory(name))))
  const reviewing = reviewRun(run, "", run.branch, () => open(input))
  await vi.waitFor(() => expect(stripVTControlCharacters(write.mock.calls.join(""))).toContain("1 of 3"), 10_000)
  await setTimeout(400)

  // The first one is for the picture on the screen. Nobody has seen the others yet.
  input.write("aaaa")
  await vi.waitFor(() => expect(stripVTControlCharacters(write.mock.calls.join(""))).toContain("2 of 3"), 10_000)
  input.write("aaaa")
  await setTimeout(600)
  input.write("q")
  const { baselines } = await reviewing

  expect(Object.keys(baselines ?? {})).toEqual(["button/default"])
})

it("ignores nothing when someone leaves without choosing a reason", async () => {
  const { code, results } = await reviewRun(createRun([storyWithIssue("desktop")]), "i 9 escape q")

  expect(results).toMatchObject([{ decisions: { violations: null } }])
  expect(code).toBe(1)
})

it("rejects an issue without asking for a reason", async () => {
  const { code, results, end } = await reviewRun(createRun([storyWithIssue("desktop")]), "r")

  expect(results).toMatchObject([{ decisions: { violations: "rejected" } }])
  expect(end).toMatch(/Rejected the accessibility issues of 1 story[^]*refracto run +Check again after a fix/)
  expect(code).toBe(1)
})

it("keeps the decisions made before stopping early", async () => {
  const { code, baselines, end } = await reviewRun(createRun([newStory("button"), newStory("card")]), "a q")

  expect(baselines).toEqual({ "button/default": { image: "image-of-button", violations: {} } })
  expect(end).toMatch(/3 left[^]*Approved 1 picture[^]*refracto review/)
  expect(code).toBe(1)
})

it("lets people go back and decide again", async () => {
  const run = createRun([withoutIssues(newStory("button")), withoutIssues(newStory("card"))])
  const { code, baselines, screens } = await reviewRun(run, "r left a a")

  expect(screens[2]).toMatch(/1 rejected, 1 left[^]*button +New, Rejected/)
  expect(Object.keys(baselines ?? {})).toEqual(["button/default", "card/default"])
  expect(code).toBe(0)
})

it("does nothing for keys that the step doesn't have", async () => {
  const { screens, results } = await reviewRun(createRun([storyWithIssue("desktop")]), "a d x 1 q")

  expect(screens).toHaveLength(1)
  expect(results).toMatchObject([{ decisions: { violations: null } }])
})

it("says when the two captures of a new story disagreed", async () => {
  const { screens } = await reviewRun(createRun([unstable(newStory("moving"))]), "q")

  expect(screens[0]).toContain("Two captures of this story disagreed")
})

it("shows the biggest differences first after a browser upgrade, then approves matching stories together", async () => {
  const run = upgradedRun()
  const { code, baselines, screens } = await reviewRun({ ...run, results: run.results.map(withoutIssues) }, "r a a")

  expect(screens).toEqual([
    expect.stringMatching(/1 of 3[^]*very-different/),
    expect.stringMatching(/2 of 3[^]*different/),
    expect.stringMatching(/3 of 3[^]*1 picture looks the same as before[^]*Approve all/)
  ])
  expect(Object.keys(baselines ?? {})).toEqual(["different/default", "same/default"])
  expect(code).toBe(1)
})

it("gives the terminal back when something goes wrong", async () => {
  const write = vi.spyOn(process.stdout, "write")

  await expect(reviewRun(createRun([newStory("button")]), "?")).rejects.toThrow(/more keys/)
  expect(write.mock.calls.some(([text]) => String(text).includes(CLOSE_SCREEN))).toBe(true)
})

it("says which branch to switch to before it asks anything", async () => {
  const run = { ...createRun([newStory("button")]), branch: "feature/buttons" }

  await expect(reviewRun(run, "a", "main")).rejects.toThrow(/Switch to feature\/buttons/)
  expect(openKeyboard).not.toHaveBeenCalled()
})

it("has nothing to ask about a run that passed", async () => {
  const { code, end } = await reviewRun(createRun([createResult()]), "")

  expect(openKeyboard).not.toHaveBeenCalled()
  expect(end).toContain("Nothing left to review")
  expect(code).toBe(0)
})

it("can return to a saved question after its pictures leave the window of loaded steps", async () => {
  const results = Array.from({ length: 503 }, (_, i) => withoutIssues(newStory("item-" + String(i).padStart(3, "0"))))
  const { screens, results: saved, end } = await reviewRun(createRun(results), "r n n p p p a q")
  expect(screens[0]).toContain("1 of 503")
  expect(screens[6]).toContain("item-000")
  expect(saved?.[0]?.decisions.image).toBe("accepted")
  expect(end).toContain("Approved 1 picture")
  expect(end).toContain("502")
})
