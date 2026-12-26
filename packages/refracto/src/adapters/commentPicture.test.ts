import { PNG } from "pngjs"
import { expect, it } from "vite-plus/test"
import type { Box } from "../contracts/runRecord.ts"
import { describeCommentPicture, drawCommentPicture, parseCommentPicture } from "./commentPicture.ts"

const hash = "a".repeat(64)
const parse = (address: string) => parseCommentPicture(new URL(address, "https://refracto.example.com"))

/** Only the size at the start is right. Nothing reads the pixels, and writing all of them takes long on a slow machine. */
function pictureOf(width: number, height: number) {
  const png = PNG.sync.write(new PNG({ width: 1, height: 1 }))
  png.writeUInt32BE(width, 16)
  png.writeUInt32BE(height, 20)

  return png
}

function draw(width: number, height: number, areas: readonly Box[] = []) {
  const drawing = drawCommentPicture(pictureOf(width, height), areas)!
  const views = [...drawing.matchAll(/viewBox="([^"]+)"/g)].map(([, view]) => view!.split(" ").map(Number))

  return { drawing, view: views[1] }
}

it("reads its own addresses, and nothing else", () => {
  const areas: Box[] = [
    [1, 2, 30, 40],
    [5, 6, 7, 8]
  ]

  expect(parse(describeCommentPicture(hash, areas))).toEqual({ hash, areas })
  expect(parse(describeCommentPicture(hash, []))).toEqual({ hash, areas: [] })
  expect(parse(`/comment/pictures/${hash}.svg?areas=1-2-3_"><script>_1-2-3-4`)).toEqual({ hash, areas: [[1, 2, 3, 4]] })
  expect(parse("/comment/pictures/part.svg")).toBeNull()
  expect(parse(`/comment/pictures/${hash}.svg/..`)).toBeNull()
})

it("shows a small picture whole, in the middle of the frame", () => {
  expect(draw(160, 50, [[0, 0, 5, 5]]).view).toEqual([-100, -50, 360, 150])
  expect(draw(720, 300, [[0, 0, 5, 5]]).view).toEqual([0, 0, 720, 300])
})

it("zooms in on what changed in a large picture, without leaving it", () => {
  const { drawing, view } = draw(1280, 800, [[600, 400, 100, 20]])
  expect(drawing).toContain('<rect x="594" y="394" width="112" height="32"')
  expect(view).toEqual([530, 360, 240, 100])
  expect(draw(1280, 800, [[1270, 790, 10, 10]]).view).toEqual([1040, 700, 240, 100])
  expect(draw(1280, 800, [[0, 0, 1280, 800]]).view?.[3]).toBeCloseTo(800)
})

it("draws one outline around the parts of a change, and another around one far away", () => {
  const { drawing } = draw(700, 290, [
    [100, 100, 20, 10],
    [300, 100, 20, 10],
    [160, 100, 90, 10],
    [600, 0, 100, 10]
  ])

  const outlines = [...drawing.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)]

  expect(outlines.map(([, ...numbers]) => numbers.map(Number))).toEqual([
    [94, 94, 232, 22],
    [594, 1, 105, 15]
  ])
})

it("draws nothing without a picture", () => {
  expect(drawCommentPicture(new Uint8Array(3), [])).toBeNull()
  expect(drawCommentPicture(new Uint8Array(40), [])).toBeNull()
})
