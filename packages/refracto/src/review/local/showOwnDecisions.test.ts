import { describe, expect, it } from "vite-plus/test"
import type { RunAnswer, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { showOwnDecisions } from "./showOwnDecisions.ts"

const answer = (personId: string, change: Partial<RunAnswer> = {}): RunAnswer => ({
  personId,
  reviewer: null,
  submittedAt: "2026-01-01T00:00:00.000Z",
  note: "",
  verdict: "approved",
  decisions: {},
  ...change
})

const story = (key: string, image: "accepted" | "rejected" | null, isHeld = false): StoryResult => {
  const result = createResult({ key })

  return {
    ...result,
    decisions: { ...result.decisions, image },
    ...(isHeld && { heldApprovals: ["image"] })
  }
}

const read = (run: RunRecord, myId: string) =>
  Object.fromEntries(showOwnDecisions(run, myId).results.map(({ key, decisions }) => [key, decisions.image]))

describe("showOwnDecisions", () => {
  const results = [story("held", "accepted", true), story("rejected", "rejected"), story("saved", "accepted")]
  const run: RunRecord = { ...createRun(results), review: null, answers: [answer("ada")] }
  const all = { held: "accepted", rejected: "rejected", saved: "accepted" }

  it("opens what others decided, but not what is in the baselines", () => {
    expect(read(run, "ben")).toEqual({ held: null, rejected: null, saved: "accepted" })
    expect(showOwnDecisions(run, "ben").results.some(({ heldApprovals }) => heldApprovals)).toBe(false)
  })

  it("shows everything to someone who has answered", () => {
    expect(read(run, "ada")).toEqual(all)
  })

  it("keeps what someone approved before they were done", () => {
    const started = {
      ...run,
      answers: [...run.answers!, answer("ben", { verdict: null, decisions: { held: { image: "accepted" } } })]
    }

    expect(read(started, "ben")).toEqual({ held: "accepted", rejected: null, saved: "accepted" })
  })

  it("shows everything once the review is over", () => {
    const { reviewer, submittedAt, note } = answer("ada")
    expect(read({ ...run, review: { reviewer, submittedAt, note } }, "ben")).toEqual(all)
  })
})
