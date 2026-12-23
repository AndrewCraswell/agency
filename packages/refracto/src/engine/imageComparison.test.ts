import { PNG } from "pngjs"
import { expect, it, onTestFinished } from "vitest"
import { createComparisonPool } from "./comparisonPool.ts"
import { compareImages } from "./imageComparison.ts"

function createImage(width: number, height: number, options: { dots?: number; compression?: number } = {}): Uint8Array {
  const image = new PNG({ width, height })
  image.data.fill(255)

  for (let dot = 0; dot < (options.dots ?? 0); dot += 1) {
    // One step darker than white, the smallest change there is.
    image.data[dot * 4] = 254
  }

  return PNG.sync.write(image, { deflateLevel: options.compression ?? 9 })
}

it("treats files with the same pixels as the same image", () => {
  expect(compareImages(createImage(8, 8), createImage(8, 8, { compression: 0 }))).toEqual({ status: "same" })
})

it("counts the smallest possible color change", () => {
  expect(compareImages(createImage(8, 8), createImage(8, 8, { dots: 3 }))).toMatchObject({
    status: "different",
    differentPixels: 3,
    totalPixels: 64,
    sizeChanged: false
  })
})

it("counts the added area when an image grows", () => {
  const result = compareImages(createImage(8, 8), createImage(8, 10))

  expect(result).toMatchObject({ status: "different", differentPixels: 16, totalPixels: 80, sizeChanged: true })
})

it("compares more images at once than it has threads, and survives a damaged one", async () => {
  const pool = createComparisonPool(2)
  onTestFinished(() => pool.close())
  const white = createImage(8, 8)

  const outcomes = await Promise.allSettled([
    pool.compare(white, new Uint8Array([1, 2, 3])),
    ...[1, 2, 3, 4, 5].map((dots) => pool.compare(white, createImage(8, 8, { dots })))
  ])

  expect(outcomes[0]?.status).toBe("rejected")
  expect(
    outcomes
      .slice(1)
      .map(
        (outcome) =>
          outcome.status === "fulfilled" && outcome.value.status === "different" && outcome.value.differentPixels
      )
  ).toEqual([1, 2, 3, 4, 5])
})

it("boxes changes that are far apart separately, and close ones together", () => {
  const white = createImage(400, 100)
  const changed = PNG.sync.read(Buffer.from(white))

  for (const [x, y] of [
    [10, 10],
    [20, 14],
    [300, 90]
  ] as const) {
    changed.data[(y * 400 + x) * 4] = 0
  }

  expect(compareImages(white, PNG.sync.write(changed))).toMatchObject({
    areas: [
      [10, 10, 11, 5],
      [300, 90, 1, 1]
    ]
  })
})

it("never draws so many boxes that they are hard to look at", () => {
  const white = createImage(1000, 1000)
  const changed = PNG.sync.read(Buffer.from(white))

  for (let y = 5; y < 1000; y += 100) {
    for (let x = 5; x < 1000; x += 100) {
      changed.data[(y * 1000 + x) * 4] = 0
    }
  }

  const result = compareImages(white, PNG.sync.write(changed))

  expect(result.status === "different" && result.areas.length).toBeLessThanOrEqual(20)
})
