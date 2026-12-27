import { PNG } from "pngjs"
import { expect, it } from "vite-plus/test"
import { imagesIn } from "../adapters/objectStorage.ts"
import type { IgnoredElements } from "../contracts/ignoredElements.ts"
import type { StoryOutcome, VisualResult } from "../contracts/runRecord.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { measurePictures } from "./measurePictures.ts"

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
    blobs
  )

  expect(measured).toEqual({
    pictureSizes: Object.fromEntries(saved.map((hash, index) => [hash, [10 + index, 8]])),
    missingPictures: ["gone"]
  })
})
