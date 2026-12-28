import type { ScaledPicture } from "./scalePicture.ts"

/** Terminals have at least this many colors for a Sixel picture. */
const MOST_COLORS = 256

/** A Sixel character is one pixel wide and six high. */
const BAND_HEIGHT = 6

/** The character for six empty pixels. Each filled one adds its own bit. */
const EMPTY = 63

/** The colors of a picture, and which one of them each pixel has. */
interface Palette {
  colors: readonly Color[]
  indexes: Uint8Array
}

type Color = readonly [red: number, green: number, blue: number]

/** Encodes a picture as Sixel, the oldest way to show one. Windows Terminal and many others have it. */
export function encodeSixel(picture: ScaledPicture): string {
  const { width, height } = picture
  const { colors, indexes } = chooseColors(picture)
  const palette = colors.map((color, index) => `#${index};2;${color.map(toPercent).join(";")}`)

  const bands = Array.from({ length: Math.ceil(height / BAND_HEIGHT) }, (_band, band) => {
    const first = band * BAND_HEIGHT

    const rows = Array.from({ length: Math.min(BAND_HEIGHT, height - first) }, (_row, row) =>
      indexes.subarray((first + row) * width, (first + row + 1) * width)
    )

    // Each color of a band is one line of characters, drawn over the ones before it.
    return [...new Set(rows.flatMap((row) => [...row]))].map((color) => `#${color}${encodeRow(rows, color)}`).join("$")
  })

  return `\u001BP0;1;0q"1;1;${width};${height}${palette.join("")}${bands.join("-")}\u001B\\`
}

function toPercent(part: number): number {
  return Math.round((part / 255) * 100)
}

function encodeRow(rows: readonly Uint8Array[], color: number): string {
  const characters = Array.from(rows[0]!, (_pixel, column) =>
    String.fromCharCode(rows.reduce((bits, row, index) => (row[column] === color ? bits + 2 ** index : bits), EMPTY))
  )

  // Repeated characters become a count, which makes flat areas small.
  return characters.join("").replaceAll(/(.)\1{3,}/g, (repeated, character) => `!${repeated.length}${character}`)
}

/** Keeps the colors that cover the most, and gives every other pixel the closest one of them. */
function chooseColors({ data }: ScaledPicture): Palette {
  const groups = new Map<number, { count: number; sums: [red: number, green: number, blue: number] }>()
  const pixelCount = data.length / 3

  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    const color = readColor(data, pixel)
    const key = groupOf(color)
    const { count, sums } = groups.get(key) ?? { count: 0, sums: [0, 0, 0] }
    groups.set(key, { count: count + 1, sums: [sums[0] + color[0], sums[1] + color[1], sums[2] + color[2]] })
  }

  const colors = [...groups.values()]
    .toSorted((a, b) => b.count - a.count)
    .slice(0, MOST_COLORS)
    .map(({ count, sums: [red, green, blue] }): Color => [red / count, green / count, blue / count])

  const closest = new Map<number, number>()

  const indexes = Uint8Array.from({ length: pixelCount }, (_pixel, pixel) => {
    const color = readColor(data, pixel)
    const key = groupOf(color)
    const index = closest.get(key) ?? findClosest(colors, color)
    closest.set(key, index)

    return index
  })

  return { colors, indexes }
}

function readColor(data: Uint8Array, pixel: number): Color {
  return [data[pixel * 3]!, data[pixel * 3 + 1]!, data[pixel * 3 + 2]!]
}

/** Colors that nobody can tell apart have the same number. */
function groupOf(color: Color): number {
  const [red, green, blue] = color.map((part) => Math.floor(part / 8))

  return red! * 1024 + green! * 32 + blue!
}

function findClosest(colors: readonly Color[], [red, green, blue]: Color): number {
  const distances = colors.map((color) => (color[0] - red) ** 2 + (color[1] - green) ** 2 + (color[2] - blue) ** 2)

  return distances.indexOf(Math.min(...distances))
}
