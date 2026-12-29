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

  expect([...findReplacedRuns(runs)]).toEqual([["old", "new"]])
  expect([...findReplacedRuns(runs.toReversed())]).toEqual([["old", "new"]])
})

it("says which run is the newest, also when there are several newer ones", () => {
  const runs = [
    run("oldest", "review", "2026-01-01"),
    run("older", "review", "2026-01-02"),
    run("newest", "approved", "2026-01-03"),
    run("capturing", "capturing", "2026-01-04")
  ]

  expect(Object.fromEntries(findReplacedRuns(runs))).toEqual({ oldest: "newest", older: "newest" })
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

it("doesn’t count the run that an approval started, once someone took that approval back", () => {
  const old = { ...run("old", "review", "2026-01-01"), decisionCommits: ["approval"] }
  const approved = { ...run("approved", "unchanged", "2026-01-02"), commit: "approval" }
  const next = { ...run("next", "review", "2026-01-03"), commit: "taken-back" }

  expect(findReplacedRuns([old, approved]).size).toBe(0)
  expect(findReplacedRuns([old, approved, next]).get("old")).toBe("next")
})
