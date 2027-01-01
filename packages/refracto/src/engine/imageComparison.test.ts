import { PNG } from "pngjs"
import { describe, expect, it, onTestFinished } from "vite-plus/test"
import { createComparisonPool } from "./comparisonPool.ts"
import { compareImages, isEmptyBeyond, measureImages } from "./imageComparison.ts"

function createImage(width: number, height: number, options: { dots?: number; compression?: number } = {}): Uint8Array {
  const image = new PNG({ width, height })
  image.data.fill(255)

  for (let dot = 0; dot < (options.dots ?? 0); dot += 1) {
    image.data[dot * 4] = 0
  }

  return PNG.sync.write(image, { deflateLevel: options.compression ?? 9 })
}

it("treats files with the same pixels as the same image", () => {
  expect(compareImages(createImage(8, 8), createImage(8, 8, { compression: 0 }))).toEqual({ status: "same" })
})

it("measures changes without encoding the CLI picture and keeps exact masks when the display groups them", async () => {
  const before = createImage(32, 32)
  const after = createImage(32, 32, { dots: 5 })
  const mask = Array.from({ length: 101 }, () => [0, 0, 1, 1] as const)
  const measured = await measureImages(before, after, mask)
  const rendered = compareImages(before, after, mask)
  expect(measured).toMatchObject({ status: "different", ignoredAreas: mask })
  expect(measured).not.toHaveProperty("diffPng")
  expect(rendered).toMatchObject(measured)
  expect(rendered).toHaveProperty("diffPng")
})

it("counts each pixel that changed", () => {
  expect(compareImages(createImage(8, 8), createImage(8, 8, { dots: 3 }))).toMatchObject({
    status: "different",
    differentPixels: 3,
    totalPixels: 64,
    sizeChanged: false
  })
})

describe("differences that are too small to see", () => {
  function fill(gray: number, dot = gray): Uint8Array {
    const image = new PNG({ width: 40, height: 40 })
    image.data.forEach((_, index) => {
      image.data[index] = index % 4 === 3 ? 255 : gray
    })
    image.data.fill(dot, 0, 3)

    return PNG.sync.write(image)
  }

  it("ignores them, even when every pixel has one", () => {
    expect(compareImages(fill(250), fill(248))).toEqual({ status: "same" })
  })

  it("counts the next gray of a design system", () => {
    expect(compareImages(fill(250), fill(245))).toMatchObject({ status: "different", differentPixels: 1600 })
  })

  it("draws and boxes only the changes that count", () => {
    const result = compareImages(fill(250), fill(249, 0))

    expect(result).toMatchObject({ differentPixels: 1, areas: [[0, 0, 1, 1]] })
    const { data } = PNG.sync.read(Buffer.from(result.status === "different" ? result.diffPng : []))
    expect([...data.subarray(0, 4)]).toEqual([255, 0, 0, 255])
    expect(data[4]).toBe(data[5])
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
  const spacing = 32
  const width = spacing * 10
  const white = createImage(width, width)
  const changed = PNG.sync.read(Buffer.from(white))

  for (let y = 5; y < width; y += spacing) {
    for (let x = 5; x < width; x += spacing) {
      changed.data[(y * width + x) * 4] = 0
    }
  }

  const result = compareImages(white, PNG.sync.write(changed))

  expect(result).toMatchObject({ status: "different", differentPixels: 100 })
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

it("knows when cutting a picture would lose something", () => {
  /** Whether nothing is left beyond 10 by 10 pixels when there is a dot at this place. */
  const isEmptyWithDot = ([x, y]: readonly [number, number]) => {
    const page = PNG.sync.read(Buffer.from(createImage(20, 30)))
    page.data[(y * page.width + x) * 4] = 254

    return isEmptyBeyond(PNG.sync.write(page), { width: 10, height: 10 })
  }

  expect(isEmptyWithDot([8, 8])).toBe(true)
  expect(isEmptyWithDot([5, 10])).toBe(false)
  expect(isEmptyWithDot([5, 29])).toBe(false)
  expect(isEmptyWithDot([19, 5])).toBe(false)
  // The last line that stays isn't empty, so nobody can tell what comes after it.
  expect(isEmptyWithDot([5, 9])).toBe(false)
})
