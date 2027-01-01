import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { limitAsync } from "es-toolkit"
import type { BaselineManifest } from "../contracts/baselines.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { readPngSize } from "../pngSize.ts"
import { hasBlob } from "./blobs.ts"
import { isOnMain } from "./mainBranch.ts"

const WEBP_MAX_DIMENSION = 16_383
const ENCODERS = 4
const QUALITY = 56
const EFFORT = 1

type Encode = (png: Uint8Array, quality: number, effort: number) => Promise<Uint8Array>

let encoder: Encode | undefined

function loadEncoder(): Encode {
  // Both src/engine and dist/engine use the same build artifact.
  const file = fileURLToPath(new URL("../../dist/native/encode-linux-x64.node", import.meta.url))

  if (process.platform === "linux" && process.arch === "x64" && existsSync(file)) {
    return createRequire(import.meta.url)(file)
  }

  // Other hosts and source checkouts without a native build use Sharp's platform binaries.
  return async (png, quality, effort) => {
    const { default: sharp } = await import("sharp")

    return sharp(png, { ignoreIcc: true }).webp({ lossless: true, effort, quality, exact: true }).toBuffer()
  }
}

async function encodeBaseline(png: Uint8Array): Promise<Uint8Array> {
  const size = readPngSize(png)

  if (!size || Math.max(size.width, size.height) > WEBP_MAX_DIMENSION) {
    return png
  }

  encoder ??= loadEncoder()
  const bytes = await encoder(png, QUALITY, EFFORT)

  return bytes.length < png.length ? bytes : png
}

/** Only the publishing job's branch and checked-in manifest can authorize promotion, never the contents of a part. */
export async function baselineImages(
  blobs: BlobStore,
  origin: Partial<Pick<RunRecord, "branch" | "pullRequest">>,
  load: () => Promise<BaselineManifest | null>
) {
  const { promote } = blobs

  if (!promote || !origin.branch || !isOnMain({ branch: origin.branch }) || origin.pullRequest) {
    return { blobs }
  }

  const manifest = await load()

  if (!manifest) {
    return { blobs }
  }

  const approved = new Set<string>()

  for (const entry of Object.values(manifest.entries)) {
    if (entry.image) {
      approved.add(entry.image)

      if (entry.ignored) {
        approved.add(entry.ignored.image)
      }
    }
  }

  const encode = limitAsync(
    async (hash: string, source?: Uint8Array) => promote(hash, encodeBaseline, source),
    ENCODERS
  )

  // A part can supply a new PNG, or a verified PR capture can already be in the bucket.
  // Measuring headers finds the latter without an extra read of every unchanged baseline.
  const publishing: BlobStore = {
    ...blobs,
    async write(hash, bytes) {
      if (!approved.has(hash)) {
        return blobs.write(hash, bytes)
      }

      if (!(await hasBlob(blobs, hash)) && approved.delete(hash)) {
        await encode(hash, bytes)
      }
    }
  }

  return {
    blobs: publishing,
    async onPng(this: void, hash: string) {
      if (approved.delete(hash)) {
        await encode(hash)
      }
    }
  }
}
