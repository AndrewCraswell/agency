import { crc32, deflateSync, inflateSync } from "node:zlib"
import { PNG } from "pngjs"
import { isWebp, readPictureSize } from "../pngSize.ts"
import { decodeWebp } from "./webpDecoder.ts"

export interface Picture {
  width: number
  height: number
  /** Red, green, blue, and alpha of each pixel. */
  data: Buffer
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** Around the content of each part of a file: its length and name before, and a checksum after. */
const PART_START = 8
const PART_END = 4

const RGB = 2
const PALETTE = 3
const RGBA = 6

/** Low levels are fast, and a difference is mostly one color anyway. */
const DIFFERENCE_LEVEL = 3

/**
 * Reads a PNG file. Chromium writes all of its screenshots in one plain form, and reading only that one takes about half as
 * long. `pngjs` reads every other form, and says what is wrong with a damaged file.
 */
export function readPng(file: Uint8Array): Picture {
  const bytes = Buffer.from(file.buffer, file.byteOffset, file.byteLength)

  const plain = readPlainPng(bytes)

  if (plain) {
    return plain
  }

  const { width, height, data } = PNG.sync.read(bytes)

  return { width, height, data }
}

/** Reads 8-bit colors in the usual order of rows. Returns null for anything else. */
function readPlainPng(bytes: Buffer): Picture | null {
  const parts = readParts(bytes)
  const header = parts?.get("IHDR")?.[0]
  const packed = parts?.get("IDAT")

  if (!header || header.length !== 13 || !packed || parts.has("tRNS")) {
    return null
  }

  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)]
  const [depth, colorType, , , interlace] = header.subarray(8)

  if (depth !== 8 || (colorType !== RGB && colorType !== RGBA) || interlace !== 0) {
    return null
  }

  const channels = colorType === RGB ? 3 : 4
  const rowBytes = width * channels + 1
  const unpacked = inflateSync(Buffer.concat(packed))

  if (unpacked.length !== rowBytes * height) {
    return null
  }

  // The first row refers to one above it, which counts as empty.
  const rows = Buffer.concat([Buffer.alloc(rowBytes), unpacked])

  for (let start = rowBytes; start < rows.length; start += rowBytes) {
    if (!restoreRow(rows, start, rowBytes, channels)) {
      return null
    }
  }

  return { width, height, data: takePixels(rows, { width, height, channels }) }
}

/** Finds the parts of a file by their names. Returns null for a file that is damaged. */
function readParts(bytes: Buffer): Map<string, Buffer[]> | null {
  if (!bytes.subarray(0, SIGNATURE.length).equals(SIGNATURE)) {
    return null
  }

  const parts = new Map<string, Buffer[]>()
  let position = SIGNATURE.length

  while (position + PART_START + PART_END <= bytes.length) {
    const start = position + PART_START
    const end = start + bytes.readUInt32BE(position)

    if (end + PART_END > bytes.length || crc32(bytes.subarray(position + 4, end)) !== bytes.readUInt32BE(end)) {
      return null
    }

    const name = bytes.toString("latin1", position + 4, start)
    parts.set(name, [...(parts.get(name) ?? []), bytes.subarray(start, end)])
    position = end + PART_END
  }

  // A file that was cut off can still have all of its pixels.
  return parts.has("IEND") && position === bytes.length ? parts : null
}

/**
 * Each row says how its bytes were made smaller: by taking away the byte to the left, the one above, or a mix of them. This
 * adds them again. Returns false for a way that doesn't exist.
 */
function restoreRow(rows: Buffer, start: number, rowBytes: number, channels: number): boolean {
  const filter = rows[start]!
  const first = start + 1
  const second = first + channels
  const end = start + rowBytes

  switch (filter) {
    case 0:
      return true
    case 1:
      for (let index = second; index < end; index += 1) {
        rows[index]! += rows[index - channels]!
      }

      return true
    case 2:
      for (let index = first; index < end; index += 1) {
        rows[index]! += rows[index - rowBytes]!
      }

      return true
    case 3:
      for (let index = first; index < second; index += 1) {
        rows[index]! += Math.floor(rows[index - rowBytes]! / 2)
      }

      for (let index = second; index < end; index += 1) {
        rows[index]! += Math.floor((rows[index - channels]! + rows[index - rowBytes]!) / 2)
      }

      return true
    case 4:
      // Nothing is to the left of the first pixel, which leaves the one above.
      for (let index = first; index < second; index += 1) {
        rows[index]! += rows[index - rowBytes]!
      }

      for (let index = second; index < end; index += 1) {
        rows[index]! += predict(rows[index - channels]!, rows[index - rowBytes]!, rows[index - rowBytes - channels]!)
      }

      return true
    default:
      return false
  }
}

/** The one of three neighbors that is closest to `left + above - corner`, as PNG defines it. */
function predict(left: number, above: number, corner: number): number {
  const toLeft = Math.abs(above - corner)
  const toAbove = Math.abs(left - corner)
  const toCorner = Math.abs(left + above - 2 * corner)

  if (toLeft <= toAbove && toLeft <= toCorner) {
    return left
  }

  return toAbove <= toCorner ? above : corner
}

/** Takes the pixels out of the rows, after the empty one. Those without alpha are opaque. */
function takePixels(rows: Buffer, { width, height, channels }: { width: number; height: number; channels: number }) {
  const data = Buffer.allocUnsafeSlow(width * height * 4)
  const rowBytes = width * channels + 1
  let to = 0

  for (let y = 1; y <= height; y += 1) {
    const start = y * rowBytes + 1

    if (channels === 4) {
      rows.copy(data, to, start, start + width * 4)
      to += width * 4
      continue
    }

    for (let from = start; from < start + width * 3; from += 3) {
      data[to] = rows[from]!
      data[to + 1] = rows[from + 1]!
      data[to + 2] = rows[from + 2]!
      data[to + 3] = 255
      to += 4
    }
  }

  return data
}

/**
 * Writes the picture of a difference, in which everything is gray except for the changes. That needs one byte for each pixel
 * instead of four.
 */
export function writeDifference({ width, height, data }: Picture, changeColor: readonly number[]): Uint8Array {
  const rows = Buffer.alloc((width + 1) * height)
  let from = 0

  for (let y = 0; y < height; y += 1) {
    const start = y * (width + 1) + 1

    for (let to = start; to < start + width; to += 1) {
      // The gray is so light that nothing in it is black. So the first color is free for the changes.
      rows[to] = data[from] === data[from + 1] ? data[from]! : 0
      from += 4
    }
  }

  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, PALETTE], 8)
  const colors = Array.from({ length: 256 }, (_, gray) => (gray === 0 ? changeColor : [gray, gray, gray]))

  return Buffer.concat([
    SIGNATURE,
    createPart("IHDR", header),
    createPart("PLTE", Buffer.from(colors.flat())),
    createPart("IDAT", deflateSync(rows, { level: DIFFERENCE_LEVEL })),
    createPart("IEND", Buffer.alloc(0))
  ])
}

function createPart(name: string, content: Buffer): Buffer {
  const part = Buffer.alloc(PART_START + content.length + PART_END)
  part.writeUInt32BE(content.length, 0)
  part.write(name, 4, "latin1")
  content.copy(part, PART_START)
  part.writeUInt32BE(crc32(part.subarray(4, PART_START + content.length)), PART_START + content.length)

  return part
}

/** Stored baselines can be lossless WebP. Captures stay on the fast PNG path. */
export async function readPicture(bytes: Uint8Array): Promise<Picture> {
  if (!isWebp(bytes)) {
    return readPng(bytes)
  }

  const size = readPictureSize(bytes)

  if (!size) {
    throw new Error("The baseline has an invalid lossless WebP header.")
  }

  const data = await decodeWebp(bytes)

  if (data.length !== size.width * size.height * 4) {
    throw new Error("The baseline has an unexpected number of pixels.")
  }

  return { ...size, data }
}

/** CLI exports are PNGs, regardless of the storage encoding. */
export async function exportPng(bytes: Uint8Array | null): Promise<Uint8Array | null> {
  if (!bytes || !isWebp(bytes)) {
    return bytes
  }

  const { width, height, data } = await readPicture(bytes)
  const image = new PNG({ width, height })
  image.data = data

  return PNG.sync.write(image)
}
