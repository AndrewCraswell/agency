import type { Box, ImageComparison } from "@better-apps/refracto/contracts/runRecord"
import type { ImageDifference } from "@better-apps/refracto/engine/imageComparison"

/** How two pictures differ, under the names that every command prints as JSON. All are null when nothing was compared. */
export interface MeasuredDifference {
  /** How much of the picture differs, from 0 to 1. */
  share: number | null
  sizeChanged: boolean | null
  areas: readonly Box[] | null
}

export function measureDifference(comparison: ImageComparison | ImageDifference | null): MeasuredDifference {
  if (!comparison || comparison.status === "unavailable") {
    return { share: null, sizeChanged: null, areas: null }
  }

  if (comparison.status === "same") {
    return { share: 0, sizeChanged: false, areas: [] }
  }

  const { differentPixels, totalPixels, sizeChanged, areas } = comparison

  // Three digits are enough, and a tiny difference never becomes 0.
  return { share: Number((differentPixels / totalPixels).toPrecision(3)), sizeChanged, areas }
}
