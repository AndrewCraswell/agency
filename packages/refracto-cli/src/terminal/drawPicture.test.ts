import { expect, it } from "vite-plus/test"
import { drawPicture } from "./drawPicture.ts"
import { fitPicture, type Pixels } from "./scalePicture.ts"

type Color = readonly [red: number, green: number, blue: number, alpha: number]

const RED: Color = [255, 0, 0, 255]
const BLUE: Color = [0, 0, 255, 255]
const character = { width: 10, height: 20 }

function paint(width: number, height: number, colorAt: (x: number, y: number) => Color): Pixels {
  const pixels = Array.from({ length: width * height }, (_, index) => colorAt(index % width, Math.floor(index / width)))

  return { width, height, data: Uint8Array.from(pixels.flat()) }
}

it("mixes the pixels that become one, so that thin lines stay visible", () => {
  const striped = paint(4, 4, (x) => (x % 2 === 0 ? RED : BLUE))

  expect([...fitPicture(striped, 2, 2).data.subarray(0, 3)]).toEqual([128, 0, 128])
})

it("shows a picture in full, with its own background on the sides", () => {
  const { data } = fitPicture(
    paint(2, 2, (x, y) => (x + y === 0 ? RED : BLUE)),
    4,
    2
  )

  expect([...data.subarray(0, 12)]).toEqual([255, 0, 0, 255, 0, 0, 0, 0, 255, 255, 0, 0])
})

it("shows only the top of a very high page", () => {
  const page = paint(10, 1000, (_x, y) => (y < 100 ? RED : BLUE))
  const { data } = fitPicture(page, 10, 10)

  expect(data.some((part, index) => index % 3 === 2 && part > 0)).toBe(false)
})

it("is white where a story draws nothing", () => {
  expect([
    ...fitPicture(
      paint(1, 1, () => [0, 0, 0, 0]),
      1,
      1
    ).data
  ]).toEqual([255, 255, 255])
})

it("puts two pixels into each character without a way to draw pictures", () => {
  const drawn = drawPicture(
    paint(2, 4, (_x, y) => (y % 2 === 0 ? RED : BLUE)),
    { columns: 2, rows: 2 },
    { background: "dark", pictures: "blocks", character }
  )

  const character2 = "\u001B[38;2;255;0;0;48;2;0;0;255m▀"
  const line = `${character2}${character2}\u001B[0m`

  expect(drawn).toEqual({ lines: [line, line] })
})

it("draws a picture as Sixel in as many pixels as its characters have", () => {
  const picture = paint(40, 40, (x) => (x < 20 ? RED : BLUE))
  const drawn = drawPicture(picture, { columns: 4, rows: 2 }, { background: "dark", pictures: "sixel", character })

  // Two colors, seven bands of six rows, and in each band half a line of one color and half a line of the other.
  const band = "#0!20~!20?$#1!20?!20~"
  const last = "#0!20N!20?$#1!20?!20N"
  const bands = [band, band, band, band, band, band, last].join("-")

  expect(drawn).toEqual({ code: `\u001BP0;1;0q"1;1;40;40#0;2;100;0;0#1;2;0;0;100${bands}\u001B\\` })
})

it("sends a Kitty picture in parts, and says only in the first one what it is", () => {
  const picture = paint(100, 100, () => RED)
  const drawn = drawPicture(picture, { columns: 10, rows: 5 }, { background: "dark", pictures: "kitty", character })
  const parts = "code" in drawn ? drawn.code.split("\u001B_G").slice(1) : []

  expect(parts).toHaveLength(10)
  expect(parts[0]).toMatch(/^a=T,f=24,s=100,v=100,c=10,r=5,z=0,q=2,C=1,m=1;/)
  expect(parts[1]).toMatch(/^m=1;/)
  expect(parts.at(-1)).toMatch(/^m=0;/)
})
