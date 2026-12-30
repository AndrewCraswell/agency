import { readdir, readFile, rm } from "node:fs/promises"
import path from "node:path"
import { limitAsync, sumBy, uniq } from "es-toolkit"
import { z } from "zod"
import { createEstimate } from "../adapters/estimateMemory.ts"
import { isMissing, writeFileSafely } from "../adapters/files.ts"
import { localFolder } from "../adapters/localFolder.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { readBlob } from "../engine/blobs.ts"
import { listReasons } from "../engine/gate.ts"
import type { FinishedPart, RunPart } from "../engine/runParts.ts"
import type { SavedCaptures } from "../engine/storySelection.ts"
import { hashBytes } from "../hash.ts"
import { PNG_HEADER_BYTES } from "../pngSize.ts"
import { findComparison } from "../review/local/describeChanges.ts"
import { findLooks } from "../review/local/findPictures.ts"
import { partSchema } from "./partSchema.ts"

const PART_FILE = "part.json"
const IMAGES_AT_ONCE = 16

export const partsDirectory = (dataDir: string) => path.join(dataDir, "parts")

/**
 * Prepares a folder for one part of a run. It gets everything that the machine that joins the parts needs: the results,
 * and the images that weren't in the blob store yet. It also gets every picture that someone has to look at, with the
 * approved one, so that people who download the part can compare them.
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
    async save(run: RunRecord, plannedKeys: readonly string[], captures: SavedCaptures | null) {
      const copyImage = limitAsync(async (hash: string) => {
        const image = await readBlob(blobs, hash)

        if (image) {
          await newImages.write(hash, image)
        }
      }, IMAGES_AT_ONCE)

      await Promise.all(uniq(run.results.flatMap(listPicturesToReview)).map(copyImage))
      await writeFileSafely(
        path.join(directory, PART_FILE),
        `${JSON.stringify({ part, plannedKeys, run, captures } satisfies FinishedPart)}\n`
      )
    }
  }
}

function listPicturesToReview(result: StoryResult): string[] {
  if (listReasons(result).length === 0) {
    return []
  }

  const { before, after } = findLooks(result)
  const comparison = findComparison(result)
  const difference = comparison?.status === "different" ? comparison.diffImage : null

  return [before?.image, after?.image, difference].filter((hash) => hash !== null && hash !== undefined)
}

/** Reads the parts that other machines saved, and puts their images in the blob store. */
export async function collectParts(dataDir: string, blobs: BlobStore): Promise<FinishedPart[]> {
  const files = await listFiles(partsDirectory(dataDir))
  const images = files.filter((file) => file.endsWith(".png"))
  await Promise.all(images.map((file) => collectImage(file, blobs)))

  return Promise.all(files.filter((file) => path.basename(file) === PART_FILE).map(readPart))
}

/**
 * The name comes from the content again, so a damaged image can't take the place of a good one. Nothing can check a small
 * copy like that, and the part can come from a stranger's fork. So a copy only counts for an image that no run had before.
 */
async function collectImage(file: string, blobs: BlobStore): Promise<void> {
  const image = await readFile(file)
  const hash = hashBytes(image)

  if (blobs.previews && !(await blobs.read(hash, PNG_HEADER_BYTES))) {
    const preview = await readIfThere(path.join(path.dirname(file), `${hash}.webp`))

    if (preview && isWebp(preview)) {
      await blobs.previews.write(hash, preview)
    }
  }

  await blobs.write(hash, image)
}

async function readIfThere(file: string): Promise<Uint8Array | null> {
  try {
    return await readFile(file)
  } catch (error) {
    if (isMissing(error)) {
      return null
    }

    throw error
  }
}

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

/** Whether every machine's part is there. Each one is in a folder with its number, such as `2-of-3`. */
export async function hasAllParts(dataDir: string): Promise<boolean> {
  const files = await listFiles(partsDirectory(dataDir))

  const folders = files
    .filter((file) => path.basename(file) === PART_FILE)
    .map((file) => path.basename(path.dirname(file)))

  return folders.length > 0 && folders.length === Number(folders[0]!.split("-of-")[1])
}

/**
 * How many bytes of memory someone needs to read the run of these parts. That is at least two for each character, because
 * the file and its text are in memory, too. Half of a part is only for joining it to the others, and doesn't count.
 */
export async function measureResults(dataDir: string): Promise<number> {
  const files = await listFiles(partsDirectory(dataDir))
  const parts = await Promise.all(files.filter((file) => path.basename(file) === PART_FILE).map(readPart))

  const estimate = createEstimate()

  return sumBy(parts, ({ run }) => Math.max(estimate(run), JSON.stringify(run).length * 2))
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
