import { describe, expect, it } from "vite-plus/test"
import type { RunAnswer, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { sliceByStory } from "../../fixtures/memoryRecords.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { joinRun } from "../../slicedRun.ts"
import { showOwnDecisions, viewRunAs } from "./showOwnDecisions.ts"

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
  const result = createResult({ key, storyId: key })

  return {
    ...result,
    decisions: { ...result.decisions, image },
    ...(isHeld && { heldApprovals: ["image"] })
  }
}

const show = async (run: RunRecord, myId: string) => joinRun(await showOwnDecisions(sliceByStory(run), myId))

const read = async (run: RunRecord, myId: string) =>
  Object.fromEntries((await show(run, myId)).results.map(({ key, decisions }) => [key, decisions.image]))

describe("viewRunAs", () => {
  it("only has what someone decided themself, also once they have answered", () => {
    const results = [story("card", "rejected"), story("saved", "accepted")]
    const answers = [answer("ada", { decisions: { card: { image: "accepted" } } }), answer("ben")]
    const { results: seen } = viewRunAs({ ...createRun(results), answers }, "ada")

    expect(seen.map(({ decisions }) => decisions.image)).toEqual(["accepted", "accepted"])
  })
})

describe("showOwnDecisions", () => {
  const results = [story("held", "accepted", true), story("rejected", "rejected"), story("saved", "accepted")]
  const run: RunRecord = { ...createRun(results), review: null, answers: [answer("ada")] }
  const all = { held: "accepted", rejected: "rejected", saved: "accepted" }

  it("opens what others decided, but not what is in the baselines", async () => {
    expect(await read(run, "ben")).toEqual({ held: null, rejected: null, saved: "accepted" })
    expect((await show(run, "ben")).results.some(({ heldApprovals }) => heldApprovals)).toBe(false)
  })

  it("shows everything to someone who has answered", async () => {
    expect(await read(run, "ada")).toEqual(all)
  })

  it("keeps what someone approved before they were done", async () => {
    const started = {
      ...run,
      answers: [...run.answers!, answer("ben", { verdict: null, decisions: { held: { image: "accepted" } } })]
    }

    expect(await read(started, "ben")).toEqual({ held: "accepted", rejected: null, saved: "accepted" })
  })

  it("keeps open what a rejected run still needs from someone", async () => {
    const { reviewer, submittedAt, note } = answer("ada")
    const review = { reviewer, submittedAt, note }

    const undecided = createResult({
      key: "open",
      storyId: "open",
      outcome: {
        status: "captured",
        visual: { status: "new", image: "new", previous: null },
        accessibility: { status: "off" },
        content: null
      }
    })

    const open = { ...run, results: [...results, undecided], review }

    expect(await read(open, "ben")).toEqual({ held: null, rejected: null, saved: "accepted", open: null })
  })

  it("shows everything once the review is over", async () => {
    const { reviewer, submittedAt, note } = answer("ada")
    expect(await read({ ...run, review: { reviewer, submittedAt, note } }, "ben")).toEqual(all)
  })
})
