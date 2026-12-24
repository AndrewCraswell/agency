import { readdir, readFile, rm } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { isMissing, writeFileSafely } from "../adapters/files.ts"
import { localFolder } from "../adapters/localFolder.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { writeBlob } from "../engine/blobs.ts"
import type { FinishedPart, RunPart } from "../engine/runParts.ts"
import { partSchema } from "./partSchema.ts"

const PART_FILE = "part.json"
const PREVIEW_FILE = /^([\da-f]{64})\.webp$/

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
    },
    previews: {
      read: async (hash) => (await blobs.previews?.read(hash)) ?? newImages.previews.read(hash),
      async write(hash, bytes) {
        await Promise.all([newImages.previews.write(hash, bytes), blobs.previews?.write(hash, bytes)])
      }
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
  await Promise.all(files.map((file) => collectPreview(file, blobs)))

  return Promise.all(files.filter((file) => path.basename(file) === PART_FILE).map(readPart))
}

async function collectPreview(file: string, blobs: BlobStore): Promise<void> {
  const [, hash] = PREVIEW_FILE.exec(path.basename(file)) ?? []
  const bytes = hash && blobs.previews ? await readFile(file) : null

  if (hash && bytes && isWebp(bytes)) {
    await blobs.previews?.write(hash, bytes)
  }
}

/** The part can come from someone else's fork, so its files don't have to be what their names say. */
function isWebp(bytes: Uint8Array): boolean {
  const text = (start: number) => String.fromCharCode(...bytes.subarray(start, start + 4))

  return text(0) === "RIFF" && text(8) === "WEBP"
}

async function readPart(file: string): Promise<FinishedPart> {
  const part = partSchema.safeParse(JSON.parse(await readFile(file, "utf8")))

  if (!part.success) {
    throw new Error(`Refracto can't use the results in ${file}.\n${z.prettifyError(part.error)}`)
  }

  return part.data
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
