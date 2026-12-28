import type { RunRecord, StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { newStory, unstable, upgradedRun } from "@better-apps/refracto/fixtures/newStories"
import { contrast, createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { readGitDetails } from "@better-apps/refracto/project/processes"
import { confirm, isCancel, log, select } from "@clack/prompts"
import { beforeEach, expect, it, onTestFinished, vi } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"
import { review } from "./review.ts"

// The prompts need a real keyboard, and starting git takes seconds on a busy machine. The saved files are real.
vi.mock("@clack/prompts", { spy: true })

vi.mock("@better-apps/refracto/project/processes", { spy: true })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(process.stdout, "write").mockReturnValue(true)
  const { stdin, stdout } = process
  const before = { stdin: stdin.isTTY, stdout: stdout.isTTY }
  stdin.isTTY = true
  stdout.isTTY = true
  onTestFinished(() => {
    stdin.isTTY = before.stdin
    stdout.isTTY = before.stdout
  })
})

interface Answers {
  choices?: string[]
  acceptMatching?: boolean
  /** The branch that is checked out, if it isn't the run's. */
  branch?: string
}

/** Starts a review in a project with this run, and answers its questions in order. */
async function reviewRun(run: RunRecord, { choices = [], acceptMatching = false, branch = run.branch }: Answers) {
  const project = await createRunProject(run)
  await project.saveBaselines(
    Object.fromEntries(run.results.flatMap(({ key, baseline }) => (baseline ? [[key, baseline]] : [])))
  )
  vi.mocked(readGitDetails).mockResolvedValue({ branch, commit: run.commit, title: null, author: null })
  const startFolder = process.cwd()
  process.chdir(project.directory)
  onTestFinished(() => process.chdir(startFolder))
  const answers = [...choices]
  vi.mocked(select).mockImplementation(async () => answers.shift())
  vi.mocked(confirm).mockResolvedValue(acceptMatching)
  const code = await review({})

  return {
    code,
    baselines: await project.readBaselines(),
    results: (await project.loadLatestRun())?.results,
    steps: vi.mocked(log.step).mock.calls.map(([text]) => text),
    questions: vi.mocked(select).mock.calls.map(([{ message }]) => message)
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

it("asks about the image of a story, then whether to ignore its issue and why", async () => {
  const { code, baselines, results, questions } = await reviewRun(createRun([newStory("button")]), {
    choices: ["accepted", "ignore", "Not a real issue"]
  })

  expect(questions).toEqual(["Approve this image?", "Ignore this issue?", "Choose a reason"])
  expect(baselines).toEqual({ "button/default": { image: "image-of-button", violations: { "color-contrast": 2 } } })
  expect(results).toMatchObject([{ ignoreReasons: { "color-contrast": "Not a real issue" } }])
  expect(code).toBe(0)
})

it("asks once about the issues that a story has in several modes", async () => {
  const label: Violation = { ...contrast, rule: "label", help: "Fields must have a label" }
  const run = createRun([storyWithIssue("desktop"), storyWithIssue("dark"), storyWithIssue("phone", label)])
  const { code, results, steps, questions } = await reviewRun(run, { choices: ["ignore", "Fix is planned"] })

  expect(steps).toEqual(["1 of 1: Button / Primary (desktop, dark, phone)"])
  expect(questions).toEqual(["Ignore these 2 issues?", "Choose a reason"])
  expect(results?.map(({ ignoreReasons }) => ignoreReasons)).toEqual([
    { "color-contrast": "Fix is planned" },
    { "color-contrast": "Fix is planned" },
    { label: "Fix is planned" }
  ])
  expect(code).toBe(0)
})

it("ignores nothing when someone leaves without choosing a reason", async () => {
  vi.mocked(isCancel).mockReturnValueOnce(false).mockReturnValueOnce(true)
  const { code, results } = await reviewRun(createRun([storyWithIssue("desktop")]), { choices: ["ignore"] })

  expect(select).toHaveBeenCalledTimes(2)
  expect(results).toMatchObject([{ decisions: { violations: null } }])
  expect(code).toBe(1)
})

it("rejects an issue without asking for a reason", async () => {
  const { code, results } = await reviewRun(createRun([storyWithIssue("desktop")]), { choices: ["reject"] })

  expect(select).toHaveBeenCalledOnce()
  expect(results).toMatchObject([{ decisions: { violations: "rejected" } }])
  expect(code).toBe(1)
})

it("keeps the decisions made before stopping early", async () => {
  const { code, baselines } = await reviewRun(createRun([newStory("button"), newStory("card")]), {
    choices: ["accepted", "stop"]
  })

  expect(baselines).toEqual({ "button/default": { image: "image-of-button", violations: {} } })
  expect(code).toBe(1)
})

it("says when the two captures of a new story disagreed", async () => {
  await reviewRun(createRun([unstable(newStory("moving"))]), { choices: ["stop"] })

  expect(log.message).toHaveBeenCalledWith(expect.stringContaining("Two captures of this story disagreed"))
})

it("shows the biggest differences first after a browser upgrade, then accepts matching stories together", async () => {
  const run = upgradedRun()

  const withoutViolations = {
    ...run,
    results: run.results.map((result) =>
      result.outcome.status === "captured"
        ? { ...result, outcome: { ...result.outcome, accessibility: { status: "off" as const } } }
        : result
    )
  }

  const { code, baselines, steps } = await reviewRun(withoutViolations, {
    choices: ["rejected", "accepted"],
    acceptMatching: true
  })

  expect(steps).toEqual([expect.stringContaining("1 of 2"), expect.stringContaining("2 of 2")])
  expect(Object.keys(baselines ?? {})).toEqual(["different/default", "same/default"])
  expect(code).toBe(1)
})

it("says which branch to switch to before it asks anything", async () => {
  const run = { ...createRun([newStory("button")]), branch: "feature/buttons" }

  await expect(reviewRun(run, { choices: ["accepted"], branch: "main" })).rejects.toThrow(/Switch to feature\/buttons/)
  expect(select).not.toHaveBeenCalled()
})

it("has nothing to ask about a run that passed", async () => {
  const { code, steps } = await reviewRun(createRun([createResult()]), {})

  expect(steps).toEqual([])
  expect(code).toBe(0)
})
