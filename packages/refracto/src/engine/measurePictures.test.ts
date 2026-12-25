import { PNG } from "pngjs"
import { expect, it } from "vite-plus/test"
import { imagesIn } from "../adapters/objectStorage.ts"
import type { StoryOutcome, VisualResult } from "../contracts/runRecord.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { measurePictures } from "./measurePictures.ts"

const { environment } = createRun([])
const comparison = { status: "unavailable" } as const

const captured = (visual: VisualResult): StoryOutcome => ({
  status: "captured",
  visual,
  accessibility: { status: "off" },
  content: null
})

it("measures every picture that a review shows, and leaves out the ones that are gone", async () => {
  const blobs = imagesIn(memoryObjects())
  const saved = ["same", "after", "before", "new", "previous", "failed", "removed"]
  await Promise.all(
    saved.map((hash, index) => blobs.write(hash, PNG.sync.write(new PNG({ width: 10 + index, height: 8 }))))
  )

  const sizes = await measurePictures(
    [
      createResult({ baseline: null, outcome: captured({ status: "unchanged", image: "same", unstable: false }) }),
      createResult({
        baseline: null,
        outcome: captured({ status: "changed", image: "after", baseline: "before", comparison, unstable: false })
      }),
      createResult({
        baseline: null,
        outcome: captured({ status: "new", image: "new", previous: { environment, image: "previous", comparison } })
      }),
      createResult({
        baseline: { image: "gone", violations: {} },
        outcome: { status: "failed", reason: "play", message: "No button", image: "failed", content: null }
      }),
      createResult({ baseline: { image: "removed", violations: {} }, outcome: { status: "removed" } })
    ],
    blobs
  )

  expect(sizes).toEqual(Object.fromEntries(saved.map((hash, index) => [hash, [10 + index, 8]])))
})
