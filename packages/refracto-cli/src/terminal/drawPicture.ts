import { encodeSixel } from "./encodeSixel.ts"
import { fitPicture, type Pixels, type ScaledPicture } from "./scalePicture.ts"
import type { Terminal } from "./terminal.ts"

/** How much text one part of a Kitty picture can have. */
const KITTY_PART_LENGTH = 4096

/** The size of a picture in characters. */
export interface PictureSize {
  columns: number
  rows: number
}

/** A picture as lines of text, or as one code that the terminal turns into a picture from the cursor on. */
export type DrawnPicture = { lines: readonly string[] } | { code: string }

export function drawPicture(
  picture: Pixels,
  { columns, rows }: PictureSize,
  { character, pictures }: Pick<Terminal, "character" | "pictures">
): DrawnPicture {
  if (pictures !== "kitty" && pictures !== "sixel") {
    // Each character holds two pixels, one above the other.
    return { lines: drawBlocks(fitPicture(picture, columns, rows * 2)) }
  }

  const scaled = fitPicture(picture, columns * character.width, rows * character.height)

  return { code: pictures === "sixel" ? encodeSixel(scaled) : encodeKitty(scaled, { columns, rows }) }
}

function drawBlocks({ width, height, data }: ScaledPicture): string[] {
  const colorAt = (column: number, row: number) => {
    const start = (row * width + column) * 3

    return data.subarray(start, start + 3).join(";")
  }

  return Array.from({ length: height / 2 }, (_row, line) => {
    const characters = Array.from(
      { length: width },
      (_column, column) => `\u001B[38;2;${colorAt(column, line * 2)};48;2;${colorAt(column, line * 2 + 1)}m▀`
    )

    return `${characters.join("")}\u001B[0m`
  })
}

/** `C=1` leaves the cursor where it is, and `q=2` keeps the terminal from answering. */
function encodeKitty({ width, height, data }: ScaledPicture, { columns, rows }: PictureSize): string {
  const text = encodeBase64(data)
  const count = Math.ceil(text.length / KITTY_PART_LENGTH)

  return Array.from({ length: count }, (_part, index) => {
    const settings = index === 0 ? `a=T,f=24,s=${width},v=${height},c=${columns},r=${rows},q=2,C=1,` : ""
    const part = text.slice(index * KITTY_PART_LENGTH, (index + 1) * KITTY_PART_LENGTH)

    return `\u001B_G${settings}m=${index < count - 1 ? 1 : 0};${part}\u001B\\`
  }).join("")
}

function encodeBase64(bytes: Uint8Array): string {
  let text = ""

  for (const byte of bytes) {
    text += String.fromCharCode(byte)
  }

  return btoa(text)
}
