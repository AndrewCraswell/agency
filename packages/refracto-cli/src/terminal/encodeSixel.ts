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
    const first = band * BAND_HEIGHT * width

    return encodeBand(indexes.subarray(first, first + BAND_HEIGHT * width), width)
  })

  return `\u001BP0;1;0q"1;1;${width};${height}${palette.join("")}${bands.join("-")}\u001B\\`
}

function toPercent(part: number): number {
  return Math.round((part / 255) * 100)
}

/** Each color of a band is one line of characters, drawn over the ones before it. */
function encodeBand(indexes: Uint8Array, width: number): string {
  const lines = new Map<number, Uint8Array>()

  for (const [pixel, color] of indexes.entries()) {
    const line = lines.get(color) ?? new Uint8Array(width).fill(EMPTY)
    lines.set(color, line)
    line[pixel % width]! += 2 ** Math.floor(pixel / width)
  }

  return [...lines].map(([color, line]) => `#${color}${encodeLine(line)}`).join("$")
}

/** Repeated characters become a count, which makes flat areas small. */
function encodeLine(line: Uint8Array): string {
  return String.fromCharCode(...line).replaceAll(
    /(.)\1{3,}/g,
    (repeated, character) => `!${repeated.length}${character}`
  )
}

/** Keeps the colors that cover the most, and gives every other pixel the closest one of them. */
function chooseColors({ data }: ScaledPicture): Palette {
  const groups = new Map<number, { count: number; red: number; green: number; blue: number }>()
  const keys = new Uint16Array(data.length / 3)

  for (const pixel of keys.keys()) {
    const [red, green, blue] = [data[pixel * 3]!, data[pixel * 3 + 1]!, data[pixel * 3 + 2]!]
    // Colors that nobody can tell apart have the same number.
    const key = Math.floor(red / 8) * 1024 + Math.floor(green / 8) * 32 + Math.floor(blue / 8)
    keys[pixel] = key
    const group = groups.get(key)

    if (group) {
      group.count += 1
      group.red += red
      group.green += green
      group.blue += blue
    } else {
      groups.set(key, { count: 1, red, green, blue })
    }
  }

  const averages = [...groups]
    .toSorted(([, a], [, b]) => b.count - a.count)
    .map(([key, { count, red, green, blue }]): [number, Color] => [key, [red / count, green / count, blue / count]])

  const colors = averages.slice(0, MOST_COLORS).map(([, color]) => color)
  const closest = new Map(averages.map(([key, color]) => [key, findClosest(colors, color)]))

  return { colors, indexes: Uint8Array.from(keys, (key) => closest.get(key)!) }
}

function findClosest(colors: readonly Color[], [red, green, blue]: Color): number {
  const distances = colors.map((color) => (color[0] - red) ** 2 + (color[1] - green) ** 2 + (color[2] - blue) ** 2)

  return distances.indexOf(Math.min(...distances))
}
