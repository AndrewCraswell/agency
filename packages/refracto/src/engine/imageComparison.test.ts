import { PNG } from "pngjs"
import { describe, expect, it, onTestFinished } from "vitest"
import { createComparisonPool } from "./comparisonPool.ts"
import { compareImages, findSizeWithoutGrowth } from "./imageComparison.ts"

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

describe("ignored areas", () => {
  /** Draws a black dot at each of these places. */
  function createDots(width: number, height: number, dots: readonly (readonly [x: number, y: number])[]): Uint8Array {
    const image = PNG.sync.read(Buffer.from(createImage(width, height)))

    for (const [x, y] of dots) {
      image.data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3)
    }

    return PNG.sync.write(image)
  }

  const white = createImage(100, 100)

  it("treats images that differ only there as the same", () => {
    const after = createDots(100, 100, [
      [10, 10],
      [19, 19],
      [70, 70]
    ])

    expect(
      compareImages(white, after, [
        [10, 10, 10, 10],
        [70, 70, 1, 1]
      ])
    ).toEqual({ status: "same" })
  })

  it("counts and outlines only what changed around them", () => {
    const after = createDots(100, 100, [
      [10, 10],
      [9, 10],
      [20, 19],
      [60, 60]
    ])

    expect(compareImages(white, after, [[10, 10, 10, 10]])).toMatchObject({
      status: "different",
      differentPixels: 3,
      totalPixels: 10_000,
      areas: [
        [9, 10, 12, 10],
        [60, 60, 1, 1]
      ]
    })
  })

  it("don't have to fit inside the image", () => {
    const after = createDots(100, 100, [
      [99, 99],
      [0, 50]
    ])

    expect(
      compareImages(white, after, [
        [90, 90, 500, 500],
        [400, 400, 10, 10]
      ])
    ).toMatchObject({ differentPixels: 1, areas: [[0, 50, 1, 1]] })
  })

  it("can make the image larger, but what they push away still counts", () => {
    const taller = createDots(100, 120, [])

    expect(compareImages(white, taller, [[0, 90, 100, 30]])).toEqual({ status: "same" })
    expect(compareImages(white, taller, [[0, 90, 50, 30]])).toMatchObject({
      status: "different",
      differentPixels: 1000,
      sizeChanged: true,
      areas: [[50, 100, 50, 20]]
    })
  })

  it("reach the threads that compare", async () => {
    const pool = createComparisonPool(1)
    onTestFinished(() => pool.close())

    await expect(pool.compare(white, createDots(100, 100, [[5, 5]]), [[0, 0, 10, 10]])).resolves.toEqual({
      status: "same"
    })
  })
})

describe("finding the size of a page without its ignored elements", () => {
  const window = { width: 10, height: 10 }

  /** Draws a page that is white, apart from a dot. */
  function drawPage(width: number, height: number, [x, y]: readonly [number, number]): Uint8Array {
    const page = PNG.sync.read(Buffer.from(createImage(width, height)))
    page.data[(y * width + x) * 4] = 0

    return PNG.sync.write(page)
  }

  it("leaves out what an ignored element adds at the end, and keeps the space that follows it", () => {
    // The page would end 4 pixels after the dot.
    expect(findSizeWithoutGrowth(drawPage(10, 40, [5, 19]), { right: 10, bottom: 36 }, window)).toEqual({
      width: 10,
      height: 24
    })
    expect(findSizeWithoutGrowth(drawPage(40, 10, [19, 5]), { right: 36, bottom: 10 }, window)).toEqual({
      width: 24,
      height: 10
    })
  })

  it("never makes a page smaller than its window", () => {
    expect(findSizeWithoutGrowth(drawPage(10, 40, [5, 2]), { right: 10, bottom: 40 }, window)).toEqual(window)
  })

  it("keeps a page that something else makes larger", () => {
    // The dot comes after the ignored element.
    expect(findSizeWithoutGrowth(drawPage(10, 40, [5, 38]), { right: 10, bottom: 30 }, window)).toBeNull()
    // So does a lot of empty space.
    expect(findSizeWithoutGrowth(drawPage(10, 40, [5, 19]), { right: 10, bottom: 20 }, window)).toBeNull()
    expect(findSizeWithoutGrowth(drawPage(10, 10, [5, 5]), { right: 10, bottom: 10 }, window)).toBeNull()
  })
})
