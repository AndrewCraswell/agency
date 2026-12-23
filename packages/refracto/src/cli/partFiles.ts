import { readdir, readFile, rm } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { isMissing, writeFileSafely } from "../adapters/files.ts"
import { localFolder } from "../adapters/localFolder.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { writeBlob } from "../engine/blobs.ts"
import type { FinishedPart, RunPart } from "../engine/runParts.ts"

/** What a part may not hold, because it can come from someone else's fork: approvals, and links that run code. */
const safePart = z.looseObject({
  run: z.looseObject({
    review: z.null(),
    results: z.array(
      z.looseObject({
        decisions: z.strictObject({ image: z.null(), violations: z.null() }),
        outcome: z.looseObject({
          accessibility: z
            .looseObject({
              violations: z.array(z.looseObject({ helpUrl: z.string().regex(/^(?:https?:\/\/|$)/) })).optional()
            })
            .optional()
        })
      })
    )
  })
})

const PART_FILE = "part.json"

const partsDirectory = (dataDir: string) => path.join(dataDir, "parts")

/**
 * Prepares a folder for one part of a run. It gets everything that the machine that joins the parts needs: the results,
 * and the images that weren't in the blob store yet.
 */
export async function startPart(dataDir: string, part: RunPart, blobs: BlobStore) {
  const directory = path.join(partsDirectory(dataDir), `${part.index}-of-${part.count}`)
  await rm(directory, { recursive: true, force: true })
  const newImages = localFolder(path.join(directory, "images"))
  const copyingBlobs: BlobStore = {
    name: blobs.name,
    read: (hash) => blobs.read(hash),
    async write(hash, bytes) {
      if (!(await blobs.read(hash))) {
        await newImages.write(hash, bytes)
      }

      await blobs.write(hash, bytes)
    }
  }

  return {
    blobs: copyingBlobs,
    save: (run: RunRecord, plannedKeys: readonly string[]) =>
      writeFileSafely(
        path.join(directory, PART_FILE),
        `${JSON.stringify({ part, plannedKeys, run } satisfies FinishedPart)}\n`
      )
  }
}

/** Reads the parts that other machines saved, and puts their images in the blob store. */
export async function collectParts(dataDir: string, blobs: BlobStore): Promise<FinishedPart[]> {
  const files = await listFiles(partsDirectory(dataDir))
  const images = files.filter((file) => file.endsWith(".png"))
  // The name comes from the content again, so a damaged image can't take the place of a good one.
  await Promise.all(images.map(async (file) => writeBlob(blobs, await readFile(file))))

  return Promise.all(
    files
      .filter((file) => path.basename(file) === PART_FILE)
      .map(async (file) => {
        const part: unknown = JSON.parse(await readFile(file, "utf8"))
        safePart.parse(part)

        return part as FinishedPart
      })
  )
}

export async function deleteParts(dataDir: string): Promise<void> {
  await rm(partsDirectory(dataDir), { recursive: true, force: true })
}

async function listFiles(directory: string): Promise<string[]> {
  try {
    const entries = await readdir(directory, { recursive: true, withFileTypes: true })

    return entries.filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name))
  } catch (error) {
    if (isMissing(error)) {
      return []
    }

    throw error
  }
}
