import path from "node:path"
import { fileExists, writeFileOnce } from "../adapters/files.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { readBlob } from "../engine/blobs.ts"
import { DATA_DIR } from "./dataDir.ts"

/**
 * Copies one of a story's pictures into the run's folder, under a name that people can read. Returns its path in the
 * project, or null when the picture isn't on this machine.
 */
export async function exportPicture(
  blobs: BlobStore,
  run: RunRecord,
  { storyId, mode }: StoryResult,
  name: "before" | "after" | "difference",
  hash: string
): Promise<string | null> {
  // Every system can open a path with forward slashes, and a script can compare it.
  const file = path.posix.join(DATA_DIR, "runs", run.id, "images", storyId, mode, `${name}.png`)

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
