import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import { createResult } from "@better-apps/refracto/fixtures/results"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import sharp from "sharp"
import { expect, it, vi } from "vite-plus/test"
import { testPng } from "./fixtures/testPng.ts"
import { readPictures } from "./readPictures.ts"

it("draws a local difference from masked inputs and reuses it without going back to storage", async () => {
  const folder = await createTemporaryFolder()
  const baseline = await sharp(testPng("before")).webp({ lossless: true }).toBuffer()

  const read = vi.fn<BlobStore["read"]>(async (hash) =>
    hash === "new" || hash === "maskedAfter" ? testPng("after") : baseline
  )

  const blobs = { name: "test", read, write: vi.fn<BlobStore["write"]>(async () => undefined) }

  const story = createResult({
    baseline: { image: "old", ignored: { image: "maskedBefore", areas: [] }, violations: {} },
    outcome: {
      status: "captured",
      content: null,
      accessibility: { status: "off" },
      ignored: { image: "maskedAfter", areas: [[0, 0, 5, 1]] },
      visual: {
        status: "changed",
        baseline: "old",
        image: "new",
        unstable: false,
        comparison: {
          status: "different",
          differentPixels: 4,
          totalPixels: 100,
          areas: [],
          sizeChanged: false,
          ignoredAreas: [[0, 0, 1, 1]]
        }
      }
    }
  })

  const first = await readPictures(story, { folder, blobs })
  expect(first.files).toHaveLength(3)
  expect(first.difference?.data[0]).toEqual(first.difference?.data[1])
  expect(Array.from(first.difference!.data.slice(4, 8))).toEqual([255, 0, 0, 255])
  expect(read).toHaveBeenCalledTimes(4)
  expect(await readPictures(story, { folder, blobs })).toEqual(first)
  expect(read).toHaveBeenCalledTimes(4)
  expect(blobs.write).not.toHaveBeenCalled()
})
