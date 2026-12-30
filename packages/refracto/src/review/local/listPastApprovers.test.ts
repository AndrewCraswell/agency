import { expect, it } from "vite-plus/test"
import type { RunRecord, RunReview, StoryResult } from "../../contracts/runRecord.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { listApprovals, listPastApprovers } from "./listPastApprovers.ts"

const ME = { id: "kat@example.com", name: "Kat", email: "kat@example.com" }

const by = (name: string, submittedAt: string): RunReview => ({
  reviewer: { name, email: `${name.toLowerCase()}@example.com` },
  submittedAt,
  note: ""
})

const decided = (decisions: Partial<StoryResult["decisions"]>) =>
  createResult({ decisions: { image: null, violations: null, ...decisions } })

const runWith = (review: RunReview | null, decisions: Partial<StoryResult["decisions"]> = { image: "accepted" }) => ({
  ...createRun([decided(decisions)]),
  review
})

const namesIn = (runs: readonly RunRecord[]) =>
  listPastApprovers(runs.flatMap(listApprovals), ME).map(({ person, approvedAt }) => [person.name, approvedAt])

it("names each person once, with their last approval, whatever the order of the runs", () => {
  const runs = [
    runWith(by("Mona", "2026-01-02T00:00:00.000Z")),
    runWith(by("Daisy", "2026-01-03T00:00:00.000Z")),
    runWith(by("Mona", "2026-01-04T00:00:00.000Z"))
  ]

  expect(listPastApprovers(runs.flatMap(listApprovals), ME)).toEqual([
    {
      person: { id: "mona@example.com", name: "Mona", email: "mona@example.com" },
      approvedAt: "2026-01-04T00:00:00.000Z"
    },
    {
      person: { id: "daisy@example.com", name: "Daisy", email: "daisy@example.com" },
      approvedAt: "2026-01-03T00:00:00.000Z"
    }
  ])
})

it("leaves out the person who asks, and reviews without a name", () => {
  const now = "2026-01-02T00:00:00.000Z"

  expect(namesIn([runWith(by("Kat", now)), runWith({ ...by("Mona", now), reviewer: null }), runWith(null)])).toEqual([])
})

it("only counts reviews that approved something", () => {
  const at = "2026-01-02T00:00:00.000Z"

  expect(namesIn([runWith(by("Mona", at), { image: "rejected" })])).toEqual([])

  const results = [
    decided({ image: "rejected" }),
    { ...decided({ image: "accepted" }), heldApprovals: ["image" as const] }
  ]

  expect(namesIn([{ ...runWith(by("Daisy", at)), results }])).toEqual([["Daisy", at]])
})

it("also knows who approved the first pictures while the rest of the run stayed open", () => {
  const at = "2026-01-02T00:00:00.000Z"

  expect(namesIn([{ ...runWith(null), earlyApprovals: [by("Mona", at)] }])).toEqual([["Mona", at]])

  // Daisy only rejected the rest, and what Mona approved stays approved.
  const results = [decided({ image: "accepted" }), decided({ image: "rejected" })]
  const rejected = { ...runWith(by("Daisy", "2026-01-03T00:00:00.000Z")), results, earlyApprovals: [by("Mona", at)] }
  expect(namesIn([rejected])).toEqual([["Mona", at]])
})
