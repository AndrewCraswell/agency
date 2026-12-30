import { expect, it, vi } from "vite-plus/test"
import { collect } from "./collect.ts"
import type { RunRecord } from "./contracts/runRecord.ts"
import { saveReview } from "./engine/decisions.ts"
import { changedCards } from "./fixtures/changedCards.ts"
import { sliceByStory } from "./fixtures/memoryRecords.ts"
import { createResult, createRun } from "./fixtures/results.ts"
import { changeSlices, everySlice, headOf, joinRun, naming, readSlices, someSlice } from "./slicedRun.ts"

const review = { reviewer: null, submittedAt: "2026-01-02T00:00:00.000Z", note: "" }
const KEYS = ["card/default", "icon/default", "menu/default"]
const accepted = { image: "accepted" } as const

/** A run where every kind of thing belongs to single results. */
const answered: RunRecord = {
  ...createRun(KEYS.map((key) => createResult({ key, storyId: key.split("/")[0]!, outcome: { status: "removed" } }))),
  answers: [
    { ...review, personId: "ada", verdict: null, decisions: { [KEYS[0]!]: accepted, [KEYS[2]!]: accepted } },
    { ...review, personId: "ben", verdict: null, decisions: {} }
  ],
  beforeReview: {
    review: null,
    results: { [KEYS[1]!]: { decisions: { image: null, violations: null } } },
    personId: "ada",
    answer: { ...review, personId: "ada", verdict: null, decisions: { [KEYS[1]!]: accepted } },
    unowned: { [KEYS[2]!]: ["image"] }
  }
}

it("puts a run together again, with what people decided about each result", async () => {
  expect(await joinRun(sliceByStory(answered))).toEqual(answered)
  expect(await joinRun(sliceByStory(createRun([])))).toEqual(createRun([]))
})

it("gives a slice only what people decided about its own results", async () => {
  const slices = sliceByStory(answered)

  expect(headOf(slices)).toMatchObject({ results: [], answers: [{ decisions: {} }, { decisions: {} }] })
  expect(headOf(slices).beforeReview).toMatchObject({ results: {}, answer: { decisions: {} }, unowned: {} })

  const isOwn = ({ answers = [], beforeReview, results: [result] }: RunRecord) =>
    [...answers.map(({ decisions }) => decisions), beforeReview?.results ?? {}, beforeReview?.unowned ?? {}].every(
      (byKey) => Object.keys(byKey).every((key) => key === result?.key)
    )

  const found = await collect(readSlices(slices))

  expect(found.map(([slice]) => isOwn(slice))).toEqual(KEYS.map(() => true))
})

it("reads no further than it has to, and changes a slice only once for several readers", async () => {
  const change = vi.fn<(slice: RunRecord) => RunRecord>((slice) => ({ ...slice, title: "Changed" }))

  const named = naming(
    sliceByStory(answered),
    KEYS.map((key) => key.split("/")[0]!)
  )

  const changed = changeSlices(named, change)
  const seen: string[] = []

  const isFound = await someSlice(changed, (slice, saved) => {
    seen.push(slice.results[0]!.key)

    return changed.change(saved) === slice && slice.results[0]!.key === KEYS[1]
  })

  expect(isFound).toBe(true)
  expect(seen).toEqual(KEYS.slice(0, 2))
  expect(change).toHaveBeenCalledTimes(2)
})

it("asks for the baselines of many slices at once", async () => {
  const { records, run } = await changedCards(["card", "icon", "menu"])
  const loadBaselines = vi.spyOn(records, "loadBaselines")

  await saveReview(
    records,
    run,
    KEYS.map((key) => ({ key, part: "image", decision: "accepted" })),
    review,
    run
  )

  expect(loadBaselines.mock.calls.map(([, keys]) => keys)).toEqual([KEYS])
})

it("asks one result of each other kind, and every story that the run names", async () => {
  const results = ["card--one", "card--two", "card--three", "icon--one"].map((storyId) =>
    createResult({
      key: `${storyId}/light`,
      storyId,
      ...(storyId.startsWith("card") && { outcome: { status: "removed" } })
    })
  )

  const seen: string[][] = []

  await everySlice(naming(sliceByStory(createRun(results)), ["card--two"]), (slice) => {
    seen.push(slice.results.map(({ outcome }) => outcome.status))

    return true
  })

  // The named story itself, and then one for both other cards and one for the icon.
  expect(seen).toEqual([["removed"], ["removed", "captured"]])
})
