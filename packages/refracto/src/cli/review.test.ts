import { confirm, log, select } from "@clack/prompts"
import { beforeEach, expect, it, onTestFinished, vi } from "vitest"
import type { RunRecord } from "../contracts/runRecord.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createRunProject, newStory, upgradedRun } from "../fixtures/runProject.ts"
import { review } from "./review.ts"

// The prompts need a real keyboard. Everything behind them, including the saved files, is real.
vi.mock("@clack/prompts", { spy: true })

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

/** Starts a review in a project with this run, and answers its questions in order. */
async function reviewRun(run: RunRecord, answers: { choices?: string[]; acceptMatching?: boolean }) {
  const project = await createRunProject(run)
  const startFolder = process.cwd()
  process.chdir(project.directory)
  onTestFinished(() => process.chdir(startFolder))
  const choices = [...(answers.choices ?? [])]
  vi.mocked(select).mockImplementation(async () => choices.shift())
  vi.mocked(confirm).mockResolvedValue(answers.acceptMatching ?? false)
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

it("has nothing to ask about a run that passed", async () => {
  const { code, steps } = await reviewRun(createRun([createResult()]), {})

  expect(steps).toEqual([])
  expect(code).toBe(0)
})
