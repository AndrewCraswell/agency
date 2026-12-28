/** A color such as `#2899F5`, or null for the background of the terminal. */
export type Pixel = string | null

const RESET = "\u001B[0m"

/** From light blue through violet to pink. The numbers say where each color is, from 0 to 1. */
const SPECTRUM = [
  { at: 0, color: "#3FC1FF" },
  { at: 0.3, color: "#4A8CFF" },
  { at: 0.55, color: "#9A6BFF" },
  { at: 0.8, color: "#E45BD0" },
  { at: 1, color: "#FF8FA3" }
]

/** Finds the color of a place in the spectrum, from 0 to 1. */
export function mixSpectrum(place: number): string {
  const next = Math.max(
    1,
    SPECTRUM.findIndex(({ at }) => at >= place)
  )

  const from = SPECTRUM[next - 1]!
  const to = SPECTRUM[next]!
  const share = (place - from.at) / (to.at - from.at)
  const target = readColor(to.color)
  const mixed = readColor(from.color).map((part, index) => Math.round(part + (target[index]! - part) * share))

  return `#${mixed.map((part) => part.toString(16).padStart(2, "0")).join("")}`
}

interface PaintOptions {
  bold?: boolean
  /** The color of the area behind the text. */
  behind?: string
}

/** Colors a piece of text. */
export function paint(text: string, color: string, { bold = false, behind }: PaintOptions = {}): string {
  const area = behind ? `48;2;${readColor(behind).join(";")};` : ""

  return `\u001B[${bold ? "1;" : ""}${area}38;2;${readColor(color).join(";")}m${text}${RESET}`
}

/** Draws pixels as lines of text. A character is twice as high as it's wide, so each holds two pixels, one above the other. */
export function paintPixels(pixels: readonly (readonly Pixel[])[]): string[] {
  return Array.from({ length: Math.ceil(pixels.length / 2) }, (_value, line) => {
    const lower = pixels[line * 2 + 1] ?? []

    return pixels[line * 2]!.map((upper, column) => paintPair(upper, lower[column] ?? null)).join("")
  })
}

function paintPair(upper: Pixel, lower: Pixel): string {
  if (upper === null) {
    return lower === null ? " " : paint("▄", lower)
  }

  if (upper === lower) {
    return paint("█", upper)
  }

  return paint("▀", upper, lower === null ? {} : { behind: lower })
}

function readColor(color: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16))
}
