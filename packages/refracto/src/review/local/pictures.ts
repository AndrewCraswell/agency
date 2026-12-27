import type { BlobStore } from "../../contracts/blobStore.ts"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { PNG_HEADER_BYTES, readPngSize } from "../../pngSize.ts"
import { PREVIEW_WIDTH, PREVIEWS } from "../../preview.ts"
import type { Picture } from "../model.ts"

/** Turns the hash of a stored image into a picture that the app can show. */
export type FindPicture = (hash: string, background: string) => Promise<Picture | null>

export interface PictureFinder {
  find: FindPicture
  /** Saves reading the pictures that the run already has the sizes of. */
  learnSizes(this: void, run: RunRecord): void
}

/** The addresses of the pictures start with `address`. */
export function createPictureFinder(blobs: BlobStore, address = ""): PictureFinder {
  const sizes = new Map<string, { width: number; height: number }>()

  const find: FindPicture = async (hash, background) => {
    const size = sizes.get(hash) ?? readPngSize(await blobs.read(hash, PNG_HEADER_BYTES))

    if (!size) {
      return null
    }

    sizes.set(hash, size)

    return {
      url: `${address}/api/pictures/${hash}`,
      ...(blobs.previews && size.width > PREVIEW_WIDTH && { previewUrl: `${address}${PREVIEWS}${hash}` }),
      ...size,
      scale: 1,
      background
    }
  }

  return {
    find,
    learnSizes({ pictureSizes = {} }) {
      for (const [hash, [width, height]] of Object.entries(pictureSizes)) {
        sizes.set(hash, { width, height })
      }
    }
  }
}
