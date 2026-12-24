import type { BlobStore } from "../../contracts/blobStore.ts"
import { PNG_HEADER_BYTES, readPngSize } from "../../pngSize.ts"
import { PREVIEW_WIDTH, PREVIEWS } from "../../preview.ts"
import type { Picture } from "../model.ts"

/** Turns the hash of a stored image into a picture that the app can show. */
export type FindPicture = (hash: string, background: string) => Promise<Picture | null>

export function createPictureFinder(blobs: BlobStore): FindPicture {
  const sizes = new Map<string, { width: number; height: number }>()

  return async (hash, background) => {
    const size = sizes.get(hash) ?? readPngSize(await blobs.read(hash, PNG_HEADER_BYTES))

    if (!size) {
      return null
    }

    sizes.set(hash, size)

    return {
      url: `/api/pictures/${hash}`,
      ...(blobs.previews && size.width > PREVIEW_WIDTH && { previewUrl: PREVIEWS + hash }),
      ...size,
      scale: 1,
      background
    }
  }
}
