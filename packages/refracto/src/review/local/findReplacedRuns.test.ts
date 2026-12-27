import { expect, it } from "vite-plus/test"
import type { RunOutcome } from "../model.ts"
import { findReplacedRuns } from "./findReplacedRuns.ts"

const run = (id: string, outcome: RunOutcome, startedAt: string, branch = "cards") => ({
  id,
  branch,
  outcome,
  startedAt
})

it("finds a run whose branch has a newer one, in any order", () => {
  const runs = [run("old", "review", "2026-01-01"), run("new", "review", "2026-01-02")]

  expect([...findReplacedRuns(runs)]).toEqual(["old"])
  expect([...findReplacedRuns(runs.toReversed())]).toEqual(["old"])
})

it.each(["approved", "rejected", "unchanged"] as const)("finds it when the newer one is %s", (outcome) => {
  expect(findReplacedRuns([run("old", "review", "2026-01-01"), run("new", outcome, "2026-01-02")]).has("old")).toBe(
    true
  )
})

it.each(["capturing", "failed"] as const)("lets it wait while the newer one is %s", (outcome) => {
  expect(findReplacedRuns([run("old", "review", "2026-01-01"), run("new", outcome, "2026-01-02")]).size).toBe(0)
})

it("leaves other branches alone, and runs that someone answered", () => {
  const runs = [
    run("other", "review", "2026-01-01", "tabs"),
    run("answered", "rejected", "2026-01-01"),
    run("new", "approved", "2026-01-02")
  ]

  expect(findReplacedRuns(runs).size).toBe(0)
})
