import { expect, it } from "vite-plus/test"
import type { RunRecord, StoryResult, VisualResult } from "../contracts/runRecord.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { markKnownUnstable } from "./knownUnstable.ts"

const comparison = { status: "unavailable" } as const

function resultWith(visual: VisualResult, key = "input/phone"): StoryResult {
  return createResult({
    key,
    outcome: { status: "captured", visual, accessibility: { status: "off" }, content: null }
  })
}

function savedRun(id: string, visual: VisualResult, key?: string): RunRecord {
  return { ...createRun([resultWith(visual, key)]), id }
}

const change: VisualResult = { status: "changed", image: "ring", baseline: "no ring", comparison, unstable: false }

it.each<[string, VisualResult]>([
  ["matched the same baseline on a second try", { status: "unchanged", image: "no ring", unstable: true }],
  ["disagreed about the same baseline", { ...change, image: "half a ring", unstable: true }],
  ["was already marked against the same baseline", { ...change, unstable: true, unstableInRun: "older" }],
  [
    "produced the image that became the baseline, as a new story",
    { status: "new", image: "no ring", previous: null, unstable: true }
  ],
  [
    "produced the image that became the baseline, as a changed one",
    { ...change, image: "no ring", baseline: "first", unstable: true }
  ]
])("marks a change when an unstable capture %s", (_name, visual) => {
  const [marked] = markKnownUnstable([resultWith(change)], [savedRun("newest", visual), savedRun("older", visual)])

  expect(marked).toEqual(resultWith({ ...change, unstable: true, unstableInRun: "newest" }))
})

it.each<[string, RunRecord]>([
  ["the captures agreed", savedRun("earlier", { status: "unchanged", image: "no ring", unstable: false })],
  // Runs saved before new stories were captured twice have no `unstable` on them.
  ["the run doesn't say", savedRun("earlier", { status: "new", image: "no ring", previous: null })],
  ["another baseline was approved", savedRun("earlier", { status: "unchanged", image: "first", unstable: true })],
  [
    "the image was approved after its own captures agreed",
    savedRun("earlier", { ...change, image: "no ring", baseline: "first", unstable: true, unstableInRun: "older" })
  ],
  [
    "it was another mode of the story",
    savedRun("earlier", { status: "unchanged", image: "no ring", unstable: true }, "input/desktop")
  ]
])("leaves a change alone when %s", (_name, earlier) => {
  expect(markKnownUnstable([resultWith(change)], [earlier])).toEqual([resultWith(change)])
})
