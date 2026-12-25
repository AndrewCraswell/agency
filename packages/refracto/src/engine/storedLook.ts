import type { IgnoredElements } from "../contracts/ignoredElements.ts"

/** The images of a story by their hashes, the way baselines keep them. */
export interface StoredLook {
  image: string
  /** Missing when nothing was marked. */
  ignored?: IgnoredElements
}

/** Finds the image that stands for a look in every comparison. */
export function findComparedImage({ image, ignored }: StoredLook): string {
  return ignored?.image ?? image
}
