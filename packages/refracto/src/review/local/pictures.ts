import type { BlobStore } from "../../contracts/blobStore.ts"
import type { Picture } from "../model.ts"

/** How much of a PNG file holds its size. */
const HEADER_BYTES = 24

/** Turns the hash of a stored image into a picture that the app can show. */
export type FindPicture = (hash: string, background: string) => Promise<Picture | null>

export function createPictureFinder(blobs: BlobStore): FindPicture {
  const sizes = new Map<string, { width: number; height: number }>()

  return async (hash, background) => {
    const size = sizes.get(hash) ?? readPngSize(await blobs.read(hash, HEADER_BYTES))

    if (!size) {
      return null
    }

    sizes.set(hash, size)

    return { url: `/api/pictures/${hash}`, ...size, scale: 1, background }
  }
}

/** Reads the size from a PNG file's header, which is much faster than decoding the image. */
function readPngSize(bytes: Uint8Array | null): { width: number; height: number } | null {
  if (!bytes || bytes.byteLength < HEADER_BYTES) {
    return null
  }

  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  return { width: header.getUint32(16), height: header.getUint32(20) }
}
