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

/**
 * Compares two PNG files pixel by pixel. Any difference counts, however small, because an unchanged story draws the same
 * pixels every time in the same environment.
 */
export function compareImages(before: Uint8Array, after: Uint8Array): ImageDifference {
  const beforeImage = PNG.sync.read(Buffer.from(before))
  const afterImage = PNG.sync.read(Buffer.from(after))
  const width = Math.max(beforeImage.width, afterImage.width)
  const height = Math.max(beforeImage.height, afterImage.height)
  const diff = new PNG({ width, height })
  const beforePixels = fitTo(beforeImage, width, height).data
  const afterPixels = fitTo(afterImage, width, height).data
  const differentPixels = pixelmatch(beforePixels, afterPixels, diff.data, width, height, {
    includeAA: true,
    threshold: 0
  })
  const sizeChanged = beforeImage.width !== afterImage.width || beforeImage.height !== afterImage.height

  if (differentPixels === 0 && !sizeChanged) {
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

/** Extends an image with transparent pixels, which differ from everything a page can draw. */
function fitTo(image: PNG, width: number, height: number): PNG {
  if (image.width === width && image.height === height) {
    return image
  }

  const canvas = new PNG({ width, height, fill: true })
  PNG.bitblt(image, canvas, 0, 0, image.width, image.height, 0, 0)

  return canvas
}
