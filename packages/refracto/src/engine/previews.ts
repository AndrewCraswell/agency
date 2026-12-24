import { Buffer } from "node:buffer"
import type { Page } from "playwright"
import type { BlobStore } from "../contracts/blobStore.ts"
import { readPngSize } from "../pngSize.ts"
import { PREVIEW_WIDTH } from "../preview.ts"
import { shrinkPicture } from "./pageScripts.ts"
import { withLimit } from "./withLimit.ts"

const TIME_LIMIT_MS = 10_000

/**
 * Saves a small copy of a wide picture, so that lists don't load whole pages to show them at the size of a stamp. The
 * browser that drew the picture also shrinks it, because Node can't write WebP. Without a copy, lists show the picture itself.
 */
export async function savePreview(page: Page, { previews }: BlobStore, hash: string, image: Uint8Array): Promise<void> {
  const size = readPngSize(image)

  if (!previews || !size || size.width <= PREVIEW_WIDTH || (await previews.read(hash))) {
    return
  }

  const shrinking = page.evaluate(shrinkPicture, { png: Buffer.from(image).toString("base64"), width: PREVIEW_WIDTH })
  const preview = await withLimit(shrinking, TIME_LIMIT_MS).catch(() => null)

  if (preview) {
    await previews.write(hash, Buffer.from(preview, "base64"))
  }
}
