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

interface PlacedPicture extends PictureSize {
  /** `DELETE_TEMPORARY_PICTURES` takes it away again. */
  isTemporary?: boolean
  /** Shows a very high picture down to its end, even though it becomes narrow. */
  isWhole?: boolean
  /** Shows where a white picture ends on a light background. */
  hasBorder?: boolean
}

const BORDER = [214, 219, 233]

/** Only Kitty keeps a picture when the text around it is deleted. Temporary ones have a layer for themselves. */
const TEMPORARY_LAYER = 1

export const DELETE_TEMPORARY_PICTURES = `\u001B_Ga=d,d=z,z=${TEMPORARY_LAYER},q=2\u001B\\`

/** Pictures that are on the screen for a while are drawn again and again. */
const drawnPictures = new WeakMap<Pixels, Map<string, DrawnPicture>>()

/** A picture as lines of text, or as one code that the terminal turns into a picture from the cursor on. */
export type DrawnPicture = { lines: readonly string[] } | { code: string }

export function drawPicture(
  picture: Pixels,
  place: PlacedPicture,
  terminal: Pick<Terminal, "background" | "character" | "pictures">
): DrawnPicture {
  const { columns, rows, isTemporary, isWhole, hasBorder } = place
  const key = JSON.stringify([columns, rows, isTemporary, isWhole, hasBorder, terminal.pictures, terminal.character])
  const known = drawnPictures.get(picture) ?? new Map<string, DrawnPicture>()
  const drawn = known.get(key) ?? encodePicture(picture, place, terminal)
  drawnPictures.set(picture, known.set(key, drawn))

  return drawn
}

function encodePicture(
  picture: Pixels,
  { columns, rows, isTemporary = false, isWhole = false, hasBorder = false }: PlacedPicture,
  { background, character, pictures }: Pick<Terminal, "background" | "character" | "pictures">
): DrawnPicture {
  if (pictures !== "kitty" && pictures !== "sixel") {
    // Each character holds two pixels, one above the other.
    return { lines: drawBlocks(fitPicture(picture, columns, rows * 2, { isWhole })) }
  }

  const scaled = fitPicture(picture, columns * character.width, rows * character.height, { isWhole })

  if (hasBorder && background === "light") {
    drawBorder(scaled)
  }

  return { code: pictures === "sixel" ? encodeSixel(scaled) : encodeKitty(scaled, { columns, rows, isTemporary }) }
}

function drawBorder({ width, height, data }: ScaledPicture): void {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += y === 0 || y === height - 1 ? 1 : width - 1) {
      data.set(BORDER, (y * width + x) * 3)
    }
  }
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
function encodeKitty({ width, height, data }: ScaledPicture, { columns, rows, isTemporary }: PlacedPicture): string {
  const layer = isTemporary ? TEMPORARY_LAYER : 0
  const text = encodeBase64(data)
  const count = Math.ceil(text.length / KITTY_PART_LENGTH)

  return Array.from({ length: count }, (_part, index) => {
    const settings = index === 0 ? `a=T,f=24,s=${width},v=${height},c=${columns},r=${rows},z=${layer},q=2,C=1,` : ""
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
