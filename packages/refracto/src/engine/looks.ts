import type { BlobStore } from "../contracts/blobStore.ts"
import type { IgnoredElements } from "../contracts/ignoredElements.ts"
import type { ImageComparison } from "../contracts/runRecord.ts"
import { hashBytes } from "../hash.ts"
import { readBlob, writeBlob } from "./blobs.ts"
import type { ComparisonPool } from "./comparisonPool.ts"
import { limitAreas } from "./ignoredAreas.ts"
import type { IgnoredCapture } from "./ignoredElements.ts"
import type { ImageDifference } from "./imageComparison.ts"

interface LookStore {
  blobs: BlobStore
  comparisons: ComparisonPool
}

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
export async function compareLooks(store: LookStore, approved: StoredLook, look: Look): Promise<ImageComparison> {
  const difference = await findDifference(store, approved, look)

  if (difference.status !== "different") {
    return difference
  }

  const { diffPng, ...details } = difference

  return { ...details, diffImage: await writeBlob(store.blobs, diffPng) }
}

/**
 * Whether a capture is certain to show an approved look, so that nobody has to capture the story again. Comparing takes
 * time, and only a story that ignores something can match an approved look with other bytes.
 */
export async function showsLook(store: LookStore, approved: StoredLook, look: Look): Promise<boolean> {
  return (
    isSameLook(approved, look.stored) ||
    (look.ignored !== null && (await findDifference(store, approved, look)).status === "same")
  )
}

/** Whether two captures of a story agree, apart from the elements that they ignore. */
export async function isRepeated({ comparisons }: LookStore, first: Look, second: Look): Promise<boolean> {
  if (isSameLook(first.stored, second.stored)) {
    return true
  }

  if (!first.ignored || !second.ignored) {
    return false
  }

  // What is behind an ignored element can change too.
  const { status } = await comparisons.compare(first.ignored.image, second.ignored.image, second.ignored.areas)

  return status === "same"
}

/**
 * Whether a story passes without a review. It also does when it ignores more than its approved look. This is the only
 * place that decides so.
 */
export function passesWithoutReview(comparison: ImageComparison): boolean {
  return comparison.status === "same"
}

/**
 * What to show as ignored on the approved image of an unchanged story. The elements may have moved since it was approved,
 * so its own areas fit best, unless the story marks something else now.
 */
export function findShownIgnored(approved: StoredLook, { stored }: Look): IgnoredElements | undefined {
  const marksTheSame = findComparedImage(stored) === approved.ignored?.image

  return marksTheSame && stored.image !== approved.image ? approved.ignored : stored.ignored
}

/** Saves those images of a capture that a result names. */
export async function writeLook(blobs: BlobStore, { image, ignored, stored }: Look, named: StoredLook): Promise<void> {
  if (stored.image === named.image) {
    await blobs.write(stored.image, image)
  }

  if (ignored && stored.ignored && stored.ignored.image === named.ignored?.image) {
    await blobs.write(stored.ignored.image, ignored.image)
  }
}

async function findDifference(
  { blobs, comparisons }: LookStore,
  approved: StoredLook,
  look: Look
): Promise<ImageDifference | { status: "unavailable" }> {
  if (isSameLook(approved, look.stored)) {
    return { status: "same" }
  }

  const before = await readBlob(blobs, findComparedImage(approved))

  if (!before) {
    return { status: "unavailable" }
  }

  const after = approved.ignored && look.ignored ? look.ignored.image : look.image

  return comparisons.compare(before, after, look.ignored?.areas)
}

function findComparedImage({ image, ignored }: StoredLook): string {
  return ignored?.image ?? image
}
