import pixelmatch from "pixelmatch"
import type { Box, ImageComparison } from "../contracts/runRecord.ts"
import { findChangedAreas } from "./changedAreas.ts"
import { MOST_IGNORED_AREAS } from "./ignoredAreas.ts"
import { readPicture, readPng, writeDifference, type Picture } from "./pngFiles.ts"

export type Measurement = Exclude<ImageComparison, { status: "unavailable" }>

type Different = Extract<Measurement, { status: "different" }>

export type ImageDifference = { status: "same" } | (Different & { diffPng: Uint8Array })

/** The capture worker needs the verdict and changed areas only. */
export async function measureImages(
  before: Uint8Array,
  after: Uint8Array,
  ignoredAreas: readonly Box[] = []
): Promise<Measurement> {
  return (
    comparePixels(await readPicture(before), await readPicture(after), ignoredAreas)?.measurement ?? { status: "same" }
  )
}

/** Only an explicit request to view or export a difference needs a PNG. */
export function compareImages(
  before: Uint8Array,
  after: Uint8Array,
  ignoredAreas: readonly Box[] = []
): ImageDifference {
  const change = comparePixels(readPng(before), readPng(after), ignoredAreas)

  return change ? { ...change.measurement, diffPng: writeDifference(change.diff, CHANGE_COLOR) } : { status: "same" }
}

/**
 * How far apart two colors can be without counting as a change, from 0 to 1 for black and white. This is about two of the 255
 * steps of a color, and less near black. Neighboring grays of a design system can be only five steps apart, so much more
 * would hide real changes.
 */
const TOLERANCE = 0.01

const CHANGE_COLOR: [red: number, green: number, blue: number] = [255, 0, 0]

interface ImageSize {
  width: number
  height: number
}

/**
 * Compares two pictures pixel by pixel. Differences in color that are too small to see don't count, and neither does
 * anything inside the ignored areas, which are places in `after`.
 */
function comparePixels(
  beforeImage: Picture,
  afterImage: Picture,
  ignoredAreas: readonly Box[]
): { measurement: Different; diff: Picture } | null {
  const width = Math.max(beforeImage.width, afterImage.width)
  const height = Math.max(beforeImage.height, afterImage.height)
  const diff: Picture = { width, height, data: Buffer.alloc(width * height * 4) }
  const beforePixels = fitTo(beforeImage, width, height).data
  const afterPixels = fitTo(afterImage, width, height).data

  const differentPixels = pixelmatch(beforePixels, afterPixels, diff.data, width, height, {
    includeAA: true,
    threshold: TOLERANCE,
    diffColor: CHANGE_COLOR,
    ...(ignoredAreas.length > 0 && { ignoreMask: createMask(ignoredAreas, { width, height }) })
  })

  const sizeChanged = beforeImage.width !== afterImage.width || beforeImage.height !== afterImage.height

  // An ignored area that reaches the edge can make the whole image larger without changing anything else.
  if (differentPixels === 0 && (!sizeChanged || ignoredAreas.length > 0)) {
    return null
  }

  return {
    diff,
    measurement: {
      status: "different",
      differentPixels,
      totalPixels: width * height,
      sizeChanged,
      areas: findChangedAreas(diff, CHANGE_COLOR),
      ...(ignoredAreas.length > MOST_IGNORED_AREAS && { ignoredAreas })
    }
  }
}

/**
 * Whether cutting a picture to a smaller size loses nothing that anyone could see. Beyond that size, every row and every
 * column of pixels has to be the same as the one before.
 */
export function isEmptyBeyond(picture: Uint8Array, size: ImageSize): boolean {
  const { data, width, height } = readPng(picture)
  const row = width * 4
  const rows = Array.from({ length: height }, (_, y) => y * row)
  const isRowRepeated = (y: number) => data.compare(data, (y - 1) * row, y * row, y * row, (y + 1) * row) === 0

  const isColumnRepeated = (x: number) =>
    rows.every((start) => data.readUInt32LE(start + x * 4) === data.readUInt32LE(start + (x - 1) * 4))

  for (let y = size.height; y < height; y += 1) {
    if (!isRowRepeated(y)) {
      return false
    }
  }

  for (let x = size.width; x < width; x += 1) {
    if (!isColumnRepeated(x)) {
      return false
    }
  }

  return true
}

/** Has a one for each pixel inside an area, and a zero for each other one. Areas can reach past the edge. */
function createMask(areas: readonly Box[], { width, height }: ImageSize): Uint8Array {
  const mask = new Uint8Array(width * height)

  for (const [left, top, areaWidth, areaHeight] of areas) {
    const right = Math.min(left + areaWidth, width)
    const bottom = Math.min(top + areaHeight, height)

    for (let y = top; y < bottom && left < right; y += 1) {
      mask.fill(1, y * width + left, y * width + right)
    }
  }

  return mask
}

/** Extends an image with transparent pixels, which differ from everything a page can draw. */
function fitTo(image: Picture, width: number, height: number): Picture {
  if (image.width === width && image.height === height) {
    return image
  }

  const data = Buffer.alloc(width * height * 4)

  for (let y = 0; y < image.height; y += 1) {
    image.data.copy(data, y * width * 4, y * image.width * 4, (y + 1) * image.width * 4)
  }

  return { width, height, data }
}
