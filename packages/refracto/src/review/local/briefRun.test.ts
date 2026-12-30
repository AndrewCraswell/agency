import { expect, it } from "vite-plus/test"
import type { RunAnswer, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { sliceByStory } from "../../fixtures/memoryRecords.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import type { RunBrief } from "../briefStore.ts"
import { briefRun, pickView } from "./briefRun.ts"
import { summarizeForReview, summarizeView } from "./describeRun.ts"
import { showOwnDecisions } from "./showOwnDecisions.ts"

const ME = { id: "kat@example.com", name: "Kat", email: "kat@example.com" }

const findPicture = async (hash: string, background: string) => ({
  url: `/api/pictures/${hash}`,
  width: 200,
  height: 100,
  scale: 1,
  background
})

const answer = (personId: string, change: Partial<RunAnswer> = {}): RunAnswer => ({
  personId,
  reviewer: { name: personId, email: `${personId}@example.com` },
  submittedAt: "2026-01-01T00:00:00.000Z",
  note: "",
  verdict: "approved",
  decisions: {},
  ...change
})

const story = (key: string, image: "accepted" | "rejected" | null, isHeld = false): StoryResult => {
  const result = createResult({
    key,
    storyId: key,
    outcome: {
      status: "captured",
      visual: { status: "new", image: key, previous: null },
      accessibility: { status: "off" },
      content: null
    }
  })

  return {
    ...result,
    decisions: { ...result.decisions, image },
    ...(isHeld && { heldApprovals: ["image"] })
  }
}

const held = createRun([story("held", "accepted", true), story("open", null), story("saved", "accepted")])
const review = { reviewer: { name: "ada", email: "ada@example.com" }, submittedAt: "2026-01-02", note: "Good" }

const runs = {
  "without changes": createRun([createResult()]),
  "with one review": { ...createRun([story("card", "accepted")]), review },
  "with a closed pull request": { ...createRun([story("card", null)]), isClosed: true },
  "that several people review": {
    ...held,
    answers: [
      answer("ada", { decisions: { held: { image: "accepted" } } }),
      answer("ben", { verdict: null, decisions: { open: { image: "accepted" } } })
    ]
  },
  "that several people have reviewed": { ...createRun([story("card", "accepted")]), review, answers: [answer("ada")] }
} satisfies Record<string, RunRecord>

it.each(Object.entries<RunRecord>(runs))("shows a run %s to everyone as its results do", async (_, run) => {
  // A database keeps it as text.
  const saved = JSON.stringify(await briefRun(sliceByStory(run), findPicture))
  const brief: RunBrief = JSON.parse(saved)

  for (const person of ["ada", "ben", "cleo", undefined]) {
    const shown = sliceByStory(run)
    const mine = person === undefined ? shown : await showOwnDecisions(shown, person)
    const expected = await summarizeForReview(mine, ME, findPicture)

    expect(summarizeView(brief, pickView(brief, person), ME)).toEqual(expected)
  }
})

it("keeps nobody's single decisions", async () => {
  const brief = await briefRun(sliceByStory(runs["that several people review"]), findPicture)

  expect(brief.answers).toHaveLength(2)
  expect(brief.answers?.flatMap((one) => Object.keys(one))).not.toContain("decisions")
  expect(brief).not.toHaveProperty("results")
})
