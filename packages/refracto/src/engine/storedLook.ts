import type { IgnoredElements } from "../contracts/ignoredElements.ts"

/** The images of a story by their hashes, the way baselines keep them. */
export interface StoredLook {
  image: string
  /** Missing when nothing was marked. */
  ignored?: IgnoredElements
}

/** A newly ignored area can only be masked on the candidate when both captures have a masked copy. */
export function comparisonImages<Before, After>(
  approved: { image: Before; ignored?: { image: Before } | null },
  candidate: { image: After; ignored?: { image: After; areas: IgnoredElements["areas"] } | null }
) {
  return {
    before: approved.ignored?.image ?? approved.image,
    after: approved.ignored && candidate.ignored ? candidate.ignored.image : candidate.image,
    areas: candidate.ignored?.areas
  }
}

/** Finds the image that stands for a look in every comparison. */
export function findComparedImage({ image, ignored }: StoredLook): string {
  return ignored?.image ?? image
}
