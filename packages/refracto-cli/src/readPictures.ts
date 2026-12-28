import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { readBlob } from "@better-apps/refracto/engine/blobs"
import { readPng } from "@better-apps/refracto/engine/pngFiles"
import { findComparison } from "@better-apps/refracto/review/local/describeChanges"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { exportPicture, pictureFolder } from "./exportPicture.ts"
import type { Pixels } from "./terminal/scalePicture.ts"

/** The pictures of a story in one mode, as far as they are on this computer. */
export interface StoryPictures {
  before: Pixels | null
  after: Pixels | null
  difference: Pixels | null
  /** Relative to the project, with forward slashes. */
  files: readonly string[]
  /** There is an approved picture, but not on this computer. */
  isBeforeMissing: boolean
}

/** Reads the pictures of a story, and copies them to where people can open them. */
export async function readPictures(runId: string, result: StoryResult, blobs: BlobStore): Promise<StoryPictures> {
  const looks = findLooks(result)
  const comparison = findComparison(result)
  const places = { blobs, folder: pictureFolder(runId) }
  const isUnchanged = result.outcome.status === "captured" && result.outcome.visual.status === "unchanged"

  const read = async (name: "after" | "before" | "difference", image: string | null | undefined) => {
    const [file, pixels] = image
      ? await Promise.all([exportPicture(places, result, name, image), readPixels(blobs, image)])
      : [null, null]

    return { file, pixels }
  }

  const [before, after, difference] = await Promise.all([
    // An unchanged story has the same picture twice.
    read("before", isUnchanged ? null : looks.before?.image),
    read("after", looks.after?.image),
    read("difference", comparison?.status === "different" ? comparison.diffImage : null)
  ])

  return {
    before: before.pixels,
    after: after.pixels,
    difference: difference.pixels,
    files: [before, after, difference].flatMap(({ file }) => file ?? []),
    isBeforeMissing: !isUnchanged && looks.before !== null && before.pixels === null
  }
}

async function readPixels(blobs: BlobStore, hash: string): Promise<Pixels | null> {
  const bytes = await readBlob(blobs, hash)

  return bytes && readPng(bytes)
}
