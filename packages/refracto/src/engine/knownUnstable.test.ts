import { expect, it } from "vite-plus/test"
import type { StoryResult, VisualResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { sliceByStory } from "../fixtures/memoryRecords.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { findKnownUnstable } from "./knownUnstable.ts"

const comparison = { status: "unavailable" } as const

function resultWith(visual: VisualResult, key = "input/phone"): StoryResult {
  return createResult({
    key,
    outcome: { status: "captured", visual, accessibility: { status: "off" }, content: null }
  })
}

function savedRun(id: string, visual: VisualResult, key?: string): SlicedRun {
  return sliceByStory({ ...createRun([resultWith(visual, key)]), id })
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
])("marks a change when an unstable capture %s", async (_name, visual) => {
  const earlier = [savedRun("newest", visual), savedRun("older", visual)]
  const mark = await findKnownUnstable(new Set(["input/phone no ring"]), earlier)
  const marked = mark(resultWith(change))

  expect(marked).toEqual(resultWith({ ...change, unstable: true, unstableInRun: "newest" }))
})

it.each<[string, SlicedRun]>([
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
])("leaves a change alone when %s", async (_name, earlier) => {
  const mark = await findKnownUnstable(new Set(["input/phone no ring"]), [earlier])
  expect(mark(resultWith(change))).toEqual(resultWith(change))
})
