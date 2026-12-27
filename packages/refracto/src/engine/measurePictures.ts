import { isString, limitAsync } from "es-toolkit"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { PNG_HEADER_BYTES, readPngSize } from "../pngSize.ts"

/** A computer can only have so many files open. */
const READS_AT_ONCE = 64

/**
 * Reads the size of every picture that a review of these results shows, and says which ones are missing. Whoever saves both
 * with the run spares the review from looking at each picture, which takes seconds when they are in the cloud.
 */
export async function measurePictures(
  results: readonly StoryResult[],
  blobs: BlobStore
): Promise<Required<Pick<RunRecord, "missingPictures" | "pictureSizes">>> {
  const hashes = [...new Set(results.flatMap(listPictures))]

  const measure = limitAsync(
    async (hash: string) => readPngSize(await blobs.read(hash, PNG_HEADER_BYTES)),
    READS_AT_ONCE
  )

  const measured = await Promise.all(hashes.map(async (hash) => ({ hash, size: await measure(hash) })))

  return {
    pictureSizes: Object.fromEntries(
      measured.flatMap(({ hash, size }) => (size ? [[hash, [size.width, size.height] as const]] : []))
    ),
    missingPictures: measured.flatMap(({ hash, size }) => (size ? [] : [hash]))
  }
}

function listPictures({ baseline, outcome }: StoryResult): string[] {
  const visual = outcome.status === "captured" ? outcome.visual : null

  const previous = visual?.status === "new" ? visual.previous : null

  return [
    baseline?.image,
    baseline?.ignored?.image,
    outcome.status === "failed" ? outcome.image : visual?.image,
    outcome.status === "captured" ? outcome.ignored?.image : null,
    visual?.status === "changed" ? visual.baseline : null,
    previous?.image,
    previous?.ignored?.image
  ].filter((hash) => isString(hash))
}
