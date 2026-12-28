import path from "node:path"
import { fileExists, writeFileOnce } from "@better-apps/refracto/adapters/files"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { readBlob } from "@better-apps/refracto/engine/blobs"
import { DATA_DIR } from "@better-apps/refracto/project/dataDir"

/** Where a run's pictures are, and where to copy the ones that someone wants to open. */
export interface PicturePlaces {
  blobs: BlobStore
  /** Relative to the project, with forward slashes. */
  folder: string
}

/** The folder for the pictures of a run that is saved on this computer. */
export const pictureFolder = (runId: string) => path.posix.join(DATA_DIR, "runs", runId, "images")

/**
 * Copies one of a story's pictures into the folder, under a name that people can read. Returns its path in the project, or
 * null when the picture isn't on this machine.
 */
export async function exportPicture(
  { blobs, folder }: PicturePlaces,
  { key, storyId, mode }: StoryResult,
  name: "before" | "after" | "difference",
  hash: string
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

  const bytes = await readBlob(blobs, hash)

  if (!bytes) {
    return null
  }

  await writeFileOnce(file, bytes)

  return file
}
