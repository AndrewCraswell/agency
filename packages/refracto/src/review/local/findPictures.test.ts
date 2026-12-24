import { expect, it } from "vitest"
import type { IgnoredElements } from "../../contracts/ignoredElements.ts"
import type { StoryResult } from "../../contracts/runRecord.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import type { Picture } from "../model.ts"
import { findPictures } from "./findPictures.ts"

const clock: IgnoredElements = { areas: [[10, 20, 60, 16]], image: "approved without clock" }
const laterClock: IgnoredElements = { areas: [[10, 20, 80, 16]], image: "new without clock" }
const list: IgnoredElements = { areas: [[0, 200, 300, 400]], image: "new without list" }

/** Finds every picture except the missing ones. They are all as large as the window, and wide enough for a small copy. */
const findExcept =
  (...missing: string[]) =>
  async (hash: string): Promise<Picture | null> =>
    missing.includes(hash)
      ? null
      : { url: hash, previewUrl: `small ${hash}`, width: 800, height: 300, scale: 1, background: "#fff" }

/** A changed story, with what it ignored when it was approved and what it ignores now. */
function createEdit(before?: IgnoredElements, after?: IgnoredElements): StoryResult {
  return createResult({
    baseline: { image: "approved", ...(before && { ignored: before }), violations: {} },
    outcome: {
      status: "captured",
      visual: {
        status: "changed",
        image: "new",
        baseline: "approved",
        comparison: { status: "unavailable" },
        unstable: false
      },
      accessibility: { status: "off" },
      content: null,
      ...(after && { ignored: after })
    }
  })
}

it("compares the pictures of most stories as they are", async () => {
  const { whole, compared, ignored } = await findPictures(createEdit(), findExcept())

  expect(whole).toMatchObject({ before: { url: "approved" }, after: { url: "new", previewUrl: "small new" } })
  expect(compared).toBe(whole)
  expect(ignored).toEqual([])
})

it("compares a story without the elements that it ignores, and knows where they were", async () => {
  const { whole, compared } = await findPictures(createEdit(clock, laterClock), findExcept())

  expect(whole).toMatchObject({ before: { url: "approved" }, after: { url: "new" } })
  expect(compared).toMatchObject({
    before: { url: "approved without clock", ignored: clock.areas },
    after: { url: "new without clock", ignored: laterClock.areas }
  })
  // Nobody saved a small copy of these.
  expect(compared.after).not.toHaveProperty("previewUrl")
  expect(compared.after).not.toHaveProperty("page")
})

it("shows the whole approved picture when nothing in it was ignored yet", async () => {
  const { compared } = await findPictures(createEdit(undefined, clock), findExcept())

  expect(compared.before).toMatchObject({ url: "approved" })
  expect(compared.before?.ignored).toBeUndefined()
  expect(compared.after).toMatchObject({ url: "approved without clock", ignored: clock.areas })
})

it("shows both pages as large as an ignored element made one of them", async () => {
  const { compared } = await findPictures(createEdit(clock, list), findExcept())

  expect(compared).toMatchObject({
    before: { height: 300, page: { width: 800, height: 600 } },
    after: { height: 300, page: { width: 800, height: 600 } }
  })
})

it("can compare a story in a fresh clone, where only the picture without the ignored elements is there", async () => {
  const result = createEdit(clock, laterClock)

  expect(await findPictures(result, findExcept("approved"))).toMatchObject({
    isBeforeMissing: false,
    whole: { before: null },
    compared: { before: { url: "approved without clock" } }
  })
  expect(await findPictures(result, findExcept("approved without clock"))).toMatchObject({
    isBeforeMissing: true,
    whole: { before: { url: "approved" } },
    compared: { before: null }
  })
})

it("compares with the picture from before a browser upgrade in the same way", async () => {
  const { environment } = createRun([])
  const upgraded = createResult({
    baseline: null,
    outcome: {
      status: "captured",
      visual: {
        status: "new",
        image: "new",
        previous: { environment, image: "previous", ignored: clock, comparison: { status: "same" } }
      },
      accessibility: { status: "off" },
      content: null,
      ignored: laterClock
    }
  })

  expect((await findPictures(upgraded, findExcept())).compared).toMatchObject({
    before: { url: "approved without clock", ignored: clock.areas },
    after: { url: "new without clock" }
  })
})
