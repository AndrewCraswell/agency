import { isString } from "es-toolkit"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { PictureSizes, StoryResult } from "../contracts/runRecord.ts"
import { PNG_HEADER_BYTES, readPngSize } from "../pngSize.ts"

/**
 * Reads the size of every picture that a review of these results shows. Whoever saves them with the run spares the review
 * from reading the start of each picture, which takes seconds when they are in the cloud.
 */
export async function measurePictures(results: readonly StoryResult[], blobs: BlobStore): Promise<PictureSizes> {
  const hashes = new Set(results.flatMap(listPictures))

  const sizes = await Promise.all(
    [...hashes].map(async (hash) => {
      const size = readPngSize(await blobs.read(hash, PNG_HEADER_BYTES))

      return size && ([hash, [size.width, size.height]] as const)
    })
  )

  return Object.fromEntries(sizes.filter((size) => size !== null))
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
