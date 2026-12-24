import pixelmatch from "pixelmatch"
import { PNG } from "pngjs"
import type { Box } from "../contracts/runRecord.ts"
import { findChangedAreas } from "./changedAreas.ts"

export type ImageDifference =
  | { status: "same" }
  | {
      status: "different"
      differentPixels: number
      totalPixels: number
      sizeChanged: boolean
      areas: readonly Box[]
      diffPng: Uint8Array
    }

interface ImageSize {
  width: number
  height: number
}

/**
 * Compares two PNG files pixel by pixel. Any difference counts, however small, because an unchanged story draws the same
 * pixels every time in the same environment. Nothing counts inside the ignored areas, which are places in `after`.
 */
export function compareImages(
  before: Uint8Array,
  after: Uint8Array,
  ignoredAreas: readonly Box[] = []
): ImageDifference {
  const beforeImage = PNG.sync.read(Buffer.from(before))
  const afterImage = PNG.sync.read(Buffer.from(after))
  const width = Math.max(beforeImage.width, afterImage.width)
  const height = Math.max(beforeImage.height, afterImage.height)
  const diff = new PNG({ width, height })
  const beforePixels = fitTo(beforeImage, width, height).data
  const afterPixels = fitTo(afterImage, width, height).data

  for (const area of ignoredAreas) {
    copyArea(beforePixels, afterPixels, area, { width, height })
  }

  const differentPixels = pixelmatch(beforePixels, afterPixels, diff.data, width, height, {
    includeAA: true,
    threshold: 0
  })
  const sizeChanged = beforeImage.width !== afterImage.width || beforeImage.height !== afterImage.height

  // An ignored area that reaches the edge can make the whole image larger without changing anything else.
  if (differentPixels === 0 && (!sizeChanged || ignoredAreas.length > 0)) {
    return { status: "same" }
  }

  return {
    status: "different",
    differentPixels,
    totalPixels: width * height,
    sizeChanged,
    areas: findChangedAreas(beforePixels, afterPixels, width, height),
    diffPng: PNG.sync.write(diff, { deflateLevel: 3 })
  }
}

/**
 * Finds how large the picture of a page would be if its ignored elements didn't make the page larger. Returns null when
 * they don't. They are hidden, so where they end the page, only its background is left, and every line of pixels is the
 * same as the one before. What follows them still counts, and a page never gets smaller than its window.
 *
 * The empty space around a text can't be told apart from the background. So the size is only certain to stay the same while
 * an ignored element ends the page. When it grows past something else that did, the page still counts as changed.
 */
export function findSizeWithoutGrowth(
  picture: Uint8Array,
  ignored: { right: number; bottom: number },
  window: ImageSize
): ImageSize | null {
  const { data, width, height } = PNG.sync.read(Buffer.from(picture))
  const row = width * 4
  const rows = Array.from({ length: height }, (_, y) => y * row)
  const isRowRepeated = (y: number) => data.compare(data, (y - 1) * row, y * row, y * row, (y + 1) * row) === 0
  const isColumnRepeated = (x: number) =>
    rows.every((start) => data.readUInt32LE(start + x * 4) === data.readUInt32LE(start + (x - 1) * 4))
  const smaller = {
    width: Math.max(window.width, width - findGrowth(width, ignored.right, isColumnRepeated)),
    height: Math.max(window.height, height - findGrowth(height, ignored.bottom, isRowRepeated))
  }

  return smaller.width < width || smaller.height < height ? smaller : null
}

/** Finds how far something ignored reaches into the lines at the end that are all the same. */
function findGrowth(length: number, ignoredEnd: number, isRepeated: (line: number) => boolean): number {
  let firstSame = length - 1

  while (firstSame > 0 && isRepeated(firstSame)) {
    firstSame -= 1
  }

  return Math.max(0, ignoredEnd - firstSame)
}

/** Copies the part of an area that is inside the image, one row at a time. */
function copyArea(from: Buffer, to: Buffer, [left, top, areaWidth, areaHeight]: Box, image: ImageSize) {
  const right = Math.min(left + areaWidth, image.width)
  const bottom = Math.min(top + areaHeight, image.height)

  for (let y = top; y < bottom && left < right; y += 1) {
    from.copy(to, (y * image.width + left) * 4, (y * image.width + left) * 4, (y * image.width + right) * 4)
  }
}

/** Extends an image with transparent pixels, which differ from everything a page can draw. */
function fitTo(image: PNG, width: number, height: number): PNG {
  if (image.width === width && image.height === height) {
    return image
  }

  const canvas = new PNG({ width, height, fill: true })
  PNG.bitblt(image, canvas, 0, 0, image.width, image.height, 0, 0)

  return canvas
}
