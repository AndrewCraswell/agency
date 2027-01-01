import path from "node:path"
import { fileExists, writeFileOnce } from "@better-apps/refracto/adapters/files"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { compareImages } from "@better-apps/refracto/engine/imageComparison"
import { exportPng } from "@better-apps/refracto/engine/pngFiles"
import { comparisonImages } from "@better-apps/refracto/engine/storedLook"
import { DATA_DIR } from "@better-apps/refracto/project/dataDir"
import { findComparison } from "@better-apps/refracto/review/local/describeChanges"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"

/** Where a run's pictures are, and where to copy the ones that someone wants to open. */
export interface PicturePlaces {
  blobs: BlobStore
  /** Relative to the project, with forward slashes. */
  folder: string
}

/** The folder for the pictures of a run that is saved on this computer. */
export const pictureFolder = (runId: string) => path.posix.join(DATA_DIR, "runs", runId, "images")

/** Export only requested files. Shared inputs load once even when both the image and the difference are needed. */
export async function exportPictures(places: PicturePlaces, result: StoryResult, includeBefore = true) {
  const { before, after } = findLooks(result)
  const recorded = findComparison(result)
  const pending = new Map<string, Promise<Uint8Array | null>>()

  function read(hash: string) {
    const found = pending.get(hash) ?? places.blobs.read(hash).then(exportPng)
    pending.set(hash, found)

    return found
  }

  async function draw() {
    if (!before || !after || recorded?.status !== "different") {
      return null
    }

    const inputs = comparisonImages(before, after)
    const [old, current] = await Promise.all([read(inputs.before), read(inputs.after)])

    if (!old || !current) {
      return null
    }

    const comparison = compareImages(old, current, recorded.ignoredAreas ?? inputs.areas)

    return comparison.status === "different" ? comparison.diffPng : null
  }

  const copy = (name: "before" | "after", hash?: string) =>
    hash ? save(places.folder, result, name, () => read(hash)) : null

  const [first, last, difference] = await Promise.all([
    includeBefore ? copy("before", before?.image) : null,
    copy("after", after?.image),
    recorded?.status === "different" ? save(places.folder, result, "difference", draw) : null
  ])

  return { before: first, after: last, difference }
}

export async function exportPicture(
  { blobs, folder }: PicturePlaces,
  result: StoryResult,
  name: "after",
  hash: string
) {
  return save(folder, result, name, () => blobs.read(hash).then(exportPng))
}

async function save(
  folder: string,
  { key, storyId, mode }: StoryResult,
  name: "before" | "after" | "difference",
  load: () => Promise<Uint8Array | null>
): Promise<string | null> {
  // Every system can open a path with forward slashes, and a script can compare it.
  const file = path.posix.join(folder, storyId, mode, `${name}.png`)

  // The run can come from a stranger's fork, and its names could lead anywhere on this computer.
  if (!path.resolve(file).startsWith(path.resolve(folder) + path.sep)) {
    throw new Error(
      `Refracto can't save pictures of ${JSON.stringify(key)}, because that name leads to another folder.`
    )
  }

  if (await fileExists(file)) {
    return file
  }

  const bytes = await load()

  if (!bytes) {
    return null
  }

  await writeFileOnce(file, bytes)

  return file
}
