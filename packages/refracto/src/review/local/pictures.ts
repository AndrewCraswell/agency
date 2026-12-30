import type { BlobStore } from "../../contracts/blobStore.ts"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { PNG_HEADER_BYTES, readPngSize } from "../../pngSize.ts"
import { PREVIEW_WIDTH, PREVIEWS } from "../../preview.ts"
import type { Picture } from "../model.ts"

/** Turns the hash of a stored image into a picture that the app can show. */
export type FindPicture = (hash: string, background: string) => Promise<Picture | null>

export interface PictureFinder {
  find: FindPicture
  /** Saves looking at the pictures that the run already knows about. */
  learnSizes(this: void, run: Pick<RunRecord, "missingPictures" | "pictureSizes">): void
}

type Size = Pick<Picture, "height" | "width">

/** The addresses of the pictures start with `address`. */
export function createPictureFinder(blobs: BlobStore, address = ""): PictureFinder {
  /** Null for a picture that a run says is missing. */
  const sizes = new Map<string, Size | null>()
  /** A review asks for some pictures more than once at the same time. */
  const reading = new Map<string, Promise<Size | null>>()

  async function readSize(hash: string): Promise<Size | null> {
    try {
      const size = readPngSize(await blobs.read(hash, PNG_HEADER_BYTES))

      if (size) {
        sizes.set(hash, size)
      }

      return size
    } finally {
      // A missing picture can come back while the app is open, so the next one to ask looks again.
      reading.delete(hash)
    }
  }

  async function findSize(hash: string): Promise<Size | null> {
    const known = sizes.get(hash)

    if (known !== undefined) {
      return known
    }

    const size = reading.get(hash) ?? readSize(hash)
    reading.set(hash, size)

    return size
  }

  return {
    async find(hash, background) {
      const size = await findSize(hash)

      return (
        size && {
          url: `${address}/api/pictures/${hash}`,
          ...(blobs.previews && size.width > PREVIEW_WIDTH && { previewUrl: `${address}${PREVIEWS}${hash}` }),
          ...size,
          scale: 1,
          background
        }
      )
    },
    learnSizes({ missingPictures = [], pictureSizes = {} }) {
      for (const [hash, [width, height]] of Object.entries(pictureSizes)) {
        sizes.set(hash, { width, height })
      }

      // Another run can have found the picture.
      for (const hash of missingPictures.filter((missing) => !sizes.has(missing))) {
        sizes.set(hash, null)
      }
    }
  }
}
