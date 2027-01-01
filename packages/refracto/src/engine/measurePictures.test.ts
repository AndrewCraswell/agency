import { PNG } from "pngjs"
import { expect, it, vi } from "vite-plus/test"
import { imagesIn } from "../adapters/objectStorage.ts"
import type { IgnoredElements } from "../contracts/ignoredElements.ts"
import type { StoryOutcome, VisualResult } from "../contracts/runRecord.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { imagePresence } from "./blobs.ts"
import { measurePictures, pictureMeasurements } from "./measurePictures.ts"

const { environment } = createRun([])
const comparison = { status: "unavailable" } as const
const without = (image: string) => ({ areas: [], image })

const captured = (visual: VisualResult, ignored?: IgnoredElements): StoryOutcome => ({
  status: "captured",
  ignored,
  visual,
  accessibility: { status: "off" },
  content: null
})

it("uses a single fresh inventory for a run, including duplicate hashes and evictions", async () => {
  const objects = memoryObjects()
  const list = vi.spyOn(objects, "list")
  const blobs = imagesIn(objects)
  await blobs.write("known", new Uint8Array([1]))
  const read = vi.spyOn(objects, "read")
  const has = vi.spyOn(objects, "has")

  const result = createResult({
    baseline: null,
    outcome: {
      status: "captured",
      visual: { status: "unchanged", image: "known", unstable: false },
      content: null,
      accessibility: { status: "off" },
      pictureSize: { width: 41, height: 22 }
    }
  })

  const measure = pictureMeasurements(blobs)
  const pages = await Promise.all([measurePictures([result, result], measure), measurePictures([result], measure)])
  expect(pages.map((page) => page.pictureSizes)).toEqual([{ known: [41, 22] }, { known: [41, 22] }])
  expect(list).toHaveBeenCalledTimes(1)
  expect(has).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
  await objects.delete(["images/known.png"])
  expect(await measurePictures([result], pictureMeasurements(blobs))).toEqual({
    missingPictures: ["known"],
    pictureSizes: {}
  })
  expect(await imagePresence(blobs)("known")).toBe(false)
})

it("coalesces concurrent presence checks without carrying cache hits between runs", async () => {
  const blobs = imagesIn(memoryObjects())
  const has = vi.fn<() => Promise<boolean>>(async () => true)
  const cache = { ...blobs, inventory: async () => null, has }
  const check = imagePresence(cache)
  await Promise.all([check("first"), check("first"), check("second")])
  expect(has).toHaveBeenCalledTimes(2)
  has.mockResolvedValue(false)
  expect(await imagePresence(cache)("first")).toBe(false)
})

it("measures every picture that a review shows, and names the ones that are gone", async () => {
  const blobs = imagesIn(memoryObjects())

  const saved = [
    "same",
    "after",
    "before",
    "new",
    "previous",
    "failed",
    "removed",
    "rest",
    "restBefore",
    "restPrevious"
  ]

  await Promise.all(
    saved.map((hash, index) => blobs.write(hash, PNG.sync.write(new PNG({ width: 10 + index, height: 8 }))))
  )

  const measured = await measurePictures(
    [
      createResult({ baseline: null, outcome: captured({ status: "unchanged", image: "same", unstable: false }) }),
      createResult({
        baseline: { image: "before", ignored: without("restBefore"), violations: {} },
        outcome: captured(
          { status: "changed", image: "after", baseline: "before", comparison, unstable: false },
          without("rest")
        )
      }),
      createResult({
        baseline: null,
        outcome: captured({
          status: "new",
          image: "new",
          previous: { environment, image: "previous", ignored: without("restPrevious"), comparison }
        })
      }),
      createResult({
        baseline: { image: "gone", violations: {} },
        outcome: { status: "failed", reason: "play", message: "No button", image: "failed", content: null }
      }),
      createResult({ baseline: { image: "removed", violations: {} }, outcome: { status: "removed" } })
    ],
    pictureMeasurements(blobs)
  )

  expect(measured).toEqual({
    pictureSizes: Object.fromEntries(saved.map((hash, index) => [hash, [10 + index, 8]])),
    missingPictures: ["gone"]
  })
})
