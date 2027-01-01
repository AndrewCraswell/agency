import type { BlobStore } from "../../contracts/blobStore.ts"
import type { LinePicture } from "../../contracts/runLines.ts"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { PICTURE_HEADER_BYTES, readPictureSize } from "../../pngSize.ts"
import { PREVIEW_WIDTH, PREVIEWS } from "../../preview.ts"
import type { Picture } from "../model.ts"

/** Turns the hash of a stored image into a picture that the app can show. */
export type FindPicture = (hash: string, background: string) => Promise<Picture | null>

/** Turns the picture of a line into one that the app can show. The line already says how large it is. */
export type ShowPicture = (picture: LinePicture, background: string) => Promise<Picture | null>

export interface PictureFinder {
  find: FindPicture
  show: ShowPicture
  /** Saves looking at the pictures that the run already knows about. */
  learnSizes(this: void, run: Pick<RunRecord, "missingPictures" | "pictureSizes">): void
}

/** Enough for what one page shows. A large run has more pictures than fit into memory, and reading a size again is quick. */
const MOST_SIZES = 20_000

type Size = Pick<Picture, "height" | "width">

/** The addresses of the pictures start with `address`. */
export function createPictureFinder(blobs: BlobStore, address = ""): PictureFinder {
  /** Null for a picture that a run says is missing. */
  const sizes = new Map<string, Size | null>()
  /** A review asks for some pictures more than once at the same time. */
  const reading = new Map<string, Promise<Size | null>>()

  function learn(hash: string, size: Size | null) {
    sizes.set(hash, size)

    if (sizes.size > MOST_SIZES) {
      const [oldest] = sizes.keys()
      sizes.delete(oldest!)
    }
  }

  async function readSize(hash: string): Promise<Size | null> {
    try {
      const size = readPictureSize(await blobs.read(hash, PICTURE_HEADER_BYTES))

      if (size) {
        learn(hash, size)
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

  const describe = (hash: string, size: Size, background: string): Picture => ({
    url: `${address}/api/pictures/${hash}`,
    ...(blobs.previews && size.width > PREVIEW_WIDTH && { previewUrl: `${address}${PREVIEWS}${hash}` }),
    ...size,
    scale: 1,
    background
  })

  async function find(hash: string, background: string): Promise<Picture | null> {
    const size = await findSize(hash)

    return size && describe(hash, size, background)
  }

  return {
    find,
    async show({ content, ignored, image, page, size }, background) {
      const picture = size
        ? describe(image, { width: size[0], height: size[1] }, background)
        : await find(image, background)

      return picture && { ...picture, ...(content && { content }), ...(ignored && { ignored }), ...(page && { page }) }
    },
    learnSizes({ missingPictures = [], pictureSizes = {} }) {
      for (const [hash, [width, height]] of Object.entries(pictureSizes)) {
        learn(hash, { width, height })
      }

      // Another run can have found the picture.
      for (const hash of missingPictures.filter((missing) => !sizes.has(missing))) {
        learn(hash, null)
      }
    }
  }
}
