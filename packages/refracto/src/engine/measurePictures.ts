import { limitAsync } from "es-toolkit"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { Viewport } from "../contracts/captureMode.ts"
import type { RunStore } from "../contracts/recordStore.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { listPictures } from "../listPictures.ts"
import { mapAhead } from "../mapAhead.ts"
import { isWebp, PICTURE_HEADER_BYTES, readPictureSize } from "../pngSize.ts"
import { imagePresence } from "./blobs.ts"

/** A computer can only have so many files open. */
const READS_AT_ONCE = 64

/** One lookup per distinct image, including pictures shared by several pages of the same run. */
export function pictureMeasurements(blobs: BlobStore, onPng?: (hash: string) => Promise<void>) {
  const has = imagePresence(blobs)
  const sizes = new Map<string, Promise<Viewport | null>>()

  const measure = limitAsync(async (hash: string, sizeHint?: Viewport) => {
    // Main's publisher must still distinguish pending PNGs from already promoted WebPs.
    if (sizeHint && !onPng) {
      return (await has(hash)) ? sizeHint : null
    }

    const header = await blobs.read(hash, PICTURE_HEADER_BYTES)
    const size = readPictureSize(header)

    if (size && header && !isWebp(header)) {
      await onPng?.(hash)
    }

    return size
  }, READS_AT_ONCE)

  return (hash: string, size?: Viewport) => {
    const result = sizes.get(hash) ?? measure(hash, size)
    sizes.set(hash, result)

    return result
  }
}

export async function measurePictures(
  results: readonly StoryResult[],
  measure: ReturnType<typeof pictureMeasurements>
): Promise<Required<Pick<RunRecord, "missingPictures" | "pictureSizes">>> {
  const hints = new Map<string, Viewport>()

  for (const { outcome } of results) {
    if (outcome.status === "captured" && outcome.pictureSize) {
      hints.set(outcome.visual.image, outcome.pictureSize)
    } else if (outcome.status === "failed" && outcome.image && outcome.pictureSize) {
      hints.set(outcome.image, outcome.pictureSize)
    }
  }

  const hashes = [...new Set(results.flatMap(listPictures))]
  const measured = await Promise.all(hashes.map(async (hash) => ({ hash, size: await measure(hash, hints.get(hash)) })))

  return {
    pictureSizes: Object.fromEntries(
      measured.flatMap(({ hash, size }) => (size ? [[hash, [size.width, size.height] as const]] : []))
    ),
    missingPictures: measured.flatMap(({ hash, size }) => (size ? [] : [hash]))
  }
}

/** Main promotion stays on the trusted host that holds the approved baseline and the native encoder. */
export async function publishMeasuredRun(
  records: Pick<RunStore, "saveRun" | "publishReview">,
  images: { blobs: BlobStore; onPng?: (hash: string) => Promise<void> },
  head: RunRecord,
  read: () => AsyncIterable<RunRecord>
) {
  if (head.pullRequest && !images.onPng && (await records.publishReview?.(head, read))) {
    return
  }

  const measure = pictureMeasurements(images.blobs, images.onPng)
  await records.saveRun(
    { ...head, pictureSizes: {}, missingPictures: [] },
    mapAhead(read(), async (slice) => ({ ...slice, ...(await measurePictures(slice.results, measure)) }))
  )
}
