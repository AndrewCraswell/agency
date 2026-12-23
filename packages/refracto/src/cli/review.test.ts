import { confirm, log, select } from "@clack/prompts"
import { beforeEach, expect, it, onTestFinished, vi } from "vitest"
import type { RunRecord } from "../contracts/runRecord.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createRunProject, newStory, unstable, upgradedRun } from "../fixtures/runProject.ts"
import { readGitDetails } from "./processes.ts"
import { review } from "./review.ts"

// The prompts need a real keyboard, and starting git takes seconds on a busy machine. The saved files are real.
vi.mock("@clack/prompts", { spy: true })
vi.mock("./processes.ts", { spy: true })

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
  vi.mocked(readGitDetails).mockResolvedValue({ branch, commit: run.commit, title: null, author: null })
  const startFolder = process.cwd()
  process.chdir(project.directory)
  onTestFinished(() => process.chdir(startFolder))
  const answers = [...choices]
  vi.mocked(select).mockImplementation(async () => answers.shift())
  vi.mocked(confirm).mockResolvedValue(acceptMatching)
  const code = await review()

  return { code, baselines: await project.readBaselines(), steps: vi.mocked(log.step).mock.calls.map(([text]) => text) }
}

it("asks about the image and the violations of each story, and passes when all are accepted", async () => {
  const { code, baselines, steps } = await reviewRun(createRun([newStory("button")]), {
    choices: ["accepted", "accepted"]
  })

  expect(steps).toHaveLength(2)
  expect(baselines).toEqual({ "button/default": { image: "image-of-button", violations: { "color-contrast": 2 } } })
  expect(code).toBe(0)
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
