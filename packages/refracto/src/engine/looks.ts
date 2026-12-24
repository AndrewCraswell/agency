import type { BlobStore } from "../contracts/blobStore.ts"
import type { IgnoredElements } from "../contracts/ignoredElements.ts"
import type { ImageComparison } from "../contracts/runRecord.ts"
import { hashBytes } from "../hash.ts"
import { readBlob, writeBlob } from "./blobs.ts"
import type { ComparisonPool } from "./comparisonPool.ts"
import { limitAreas } from "./ignoredAreas.ts"
import type { IgnoredCapture } from "./ignoredElements.ts"

/** The images of a story by their hashes, the way baselines keep them. */
export interface StoredLook {
  image: string
  /** Missing when nothing was marked. */
  ignored?: IgnoredElements
}

/** What a story looks like in one capture. */
export interface Look {
  image: Uint8Array
  ignored: IgnoredCapture | null
  stored: StoredLook
}

export function createLook(image: Uint8Array, ignored: IgnoredCapture | null): Look {
  return {
    image,
    ignored,
    stored: {
      image: hashBytes(image),
      ...(ignored && { ignored: { areas: limitAreas(ignored.areas), image: hashBytes(ignored.image) } })
    }
  }
}

/** Whether two looks are certain to be the same, apart from the elements that they ignore. */
export function isSameLook(a: StoredLook, b: StoredLook): boolean {
  return a.image === b.image || findComparedImage(a) === findComparedImage(b)
}

/**
 * Compares a capture with an approved look. Both are compared without their ignored elements, so it doesn't matter where
 * those were or how large. A look that was approved before anything was marked has only its whole image. Then only the
 * places that the elements cover now can be left out.
 */
export async function compareLooks(
  { blobs, comparisons }: { blobs: BlobStore; comparisons: ComparisonPool },
  approved: StoredLook,
  look: Look
): Promise<ImageComparison> {
  if (isSameLook(approved, look.stored)) {
    return { status: "same" }
  }

  const before = await readBlob(blobs, findComparedImage(approved))

  if (!before) {
    return { status: "unavailable" }
  }

  const after = approved.ignored && look.ignored ? look.ignored.image : look.image
  const difference = await comparisons.compare(before, after, look.ignored?.areas)

  if (difference.status === "same") {
    return difference
  }

  const { diffPng, ...details } = difference

  return { ...details, diffImage: await writeBlob(blobs, diffPng) }
}

function findComparedImage({ image, ignored }: StoredLook): string {
  return ignored?.image ?? image
}
