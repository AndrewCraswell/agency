import { createReadStream } from "node:fs"
import { opendir, readFile, rm } from "node:fs/promises"
import path from "node:path"
import { limitAsync } from "es-toolkit"
import { z } from "zod"
import { isMissing, writeFileSafely } from "../adapters/files.ts"
import { localFolder } from "../adapters/localFolder.ts"
import { collect } from "../collect.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { StoryResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { hasBlob } from "../engine/blobs.ts"
import { listReasons } from "../engine/gate.ts"
import type { FinishedPart, OpenedPart, RunPart } from "../engine/runParts.ts"
import { type SavedCaptures, captureTables } from "../engine/storySelection.ts"
import { hashBytes, hashTexts } from "../hash.ts"
import { listPictures } from "../listPictures.ts"
import { mapAhead } from "../mapAhead.ts"
import { isWebp } from "../pngSize.ts"
import { headOf, readSlices } from "../slicedRun.ts"
import type { Spool } from "../spool.ts"
import { encodeCaptures, captureLists } from "./capturesFile.ts"
import { partSchema } from "./partSchema.ts"
import { takeLists } from "./takeLists.ts"

const PART_FILE = "part.json"
const IMAGES_AT_ONCE = 16

/** How many results to check at the same time. */
const RESULTS_AT_ONCE = 100

/** A thousand times as much as a result usually has. One that is larger can only be there to fill the memory. */
const MOST_IN_RESULT = 2_000_000

/** The same for everything in a part that isn't a list, such as the names of the rules that passed. */
const MOST_IN_REST = 5_000_000

const CHUNK_BYTES = 256 * 1024

export const partsDirectory = (dataDir: string) => path.join(dataDir, "parts")

/**
 * Prepares a folder for one part of a run. It gets everything that the machine that joins the parts needs: the results,
 * and, for portable parts, any new pictures and every pair needed for review. Shared farms already hold the pixels.
 */
export async function startPart(dataDir: string, part: RunPart, blobs: BlobStore) {
  const directory = path.join(partsDirectory(dataDir), `${part.index}-of-${part.count}`)
  await rm(directory, { recursive: true, force: true })
  const newImages = localFolder(path.join(directory, "images"))

  const copied = new Set<string>()

  const copyingBlobs: BlobStore = {
    name: blobs.name,
    has: (hash) => hasBlob(blobs, hash),
    read: (hash, length) => blobs.read(hash, length),
    async write(hash, bytes) {
      if (!(await hasBlob(blobs, hash))) {
        await newImages.write(hash, bytes)
        copied.add(hash)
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
    blobs: blobs.sharedWithPublisher ? blobs : copyingBlobs,
    async save(run: SlicedRun, plannedKeys: readonly string[], captures: SavedCaptures | null) {
      const copyImage = limitAsync(async (hash: string) => {
        const image = await blobs.read(hash)

        if (image) {
          await newImages.write(hash, image)
        }
      }, IMAGES_AT_ONCE)

      async function* contents() {
        const { results: _, ...head } = headOf(run)
        yield JSON.stringify({ part }).slice(0, -1) + ',"plannedKeys":['

        for (let index = 0; index < plannedKeys.length; index += RESULTS_AT_ONCE) {
          yield (index ? "," : "") + JSON.stringify(plannedKeys.slice(index, index + RESULTS_AT_ONCE)).slice(1, -1)
        }

        yield '],"run":' + JSON.stringify(head).slice(0, -1) + ',"results":['
        let separator = ""

        for await (const [{ results }] of readSlices(run)) {
          if (results.length) {
            if (!blobs.sharedWithPublisher) {
              const needed = results.flatMap(listPicturesToReview).filter((hash) => {
                if (copied.has(hash)) {
                  return false
                }

                copied.add(hash)

                return true
              })

              await Promise.all(needed.map(copyImage))
            }

            yield separator + JSON.stringify(results).slice(1, -1)
            separator = ","
          }
        }

        yield ']},"captures":'
        yield* encodeCaptures(captures)
        yield "}\n"
      }

      await writeFileSafely(path.join(directory, PART_FILE), contents())
    }
  }
}

function listPicturesToReview(result: StoryResult): string[] {
  if (listReasons(result).length === 0) {
    return []
  }

  return listPictures(result)
}

/** Puts the images of the parts that other machines saved in the blob store. */
export async function collectImages(dataDir: string, blobs: BlobStore): Promise<void> {
  const collected = new Set<string>()

  const collecting = mapAhead(
    listFiles(partsDirectory(dataDir), (name) => name.endsWith(".png")),
    (file) => collectImage(file, blobs, collected),
    IMAGES_AT_ONCE
  )

  for await (const _done of collecting) {
    // Only so many of them are in memory at the same time.
  }
}

/**
 * The name comes from the content again, so a damaged image can't take the place of a good one. Nothing can check a small
 * copy like that, and the part can come from a stranger's fork. So a copy only counts for an image that no run had before.
 */
async function collectImage(file: string, blobs: BlobStore, collected: Set<string>): Promise<void> {
  const image = await readFile(file)

  // A copy of an approved WebP is here for offline review. Only the original PNG can establish a new hash.
  if (isWebp(image)) {
    return
  }

  const hash = hashBytes(image)

  if (collected.has(hash)) {
    return
  }

  collected.add(hash)

  if (await hasBlob(blobs, hash)) {
    return
  }

  if (blobs.previews) {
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

/**
 * Opens the parts that other machines saved. Their results stay on disk until someone reads them. What each machine keeps
 * for later runs is about as large, so only whoever needs it gets it.
 */
export async function openParts(dataDir: string, cache?: Spool): Promise<OpenedPart[]> {
  const parts: OpenedPart[] = []

  for await (const file of listPartFiles(dataDir)) {
    parts.push(await openPart(file, cache))
  }

  return parts
}

async function openPart(file: string, cache?: Spool): Promise<OpenedPart> {
  const tables = cache && captureTables(cache)
  const plan = hashTexts()
  let planned = 0
  let resultCharacters = 0

  const lists = takeLists({
    lists: [
      ...(tables ? captureLists(tables, true) : []),
      {
        path: ["plannedKeys"],
        onItem(text) {
          plan.add(text)
          planned += 1
        }
      },
      {
        path: ["run", "results"],
        onItem(text) {
          // A comma follows every result but the last one.
          resultCharacters += text.length + 1
        }
      }
    ],
    dropped: tables ? [] : [["captures"]],
    mostInItem: MOST_IN_RESULT,
    mostLeft: MOST_IN_REST
  })

  for await (const chunk of readText(file)) {
    lists.add(chunk)
  }

  const { captures, ...rest } = checkPart(file, JSON.parse(lists.finish()))
  const { part, run } = rest

  return {
    part,
    plan: { count: planned, hash: plan.finish() },
    run,
    captures: captures && tables ? { ...captures, ...tables } : null,
    characters: JSON.stringify(run).length + Math.max(resultCharacters - 1, 0),
    readResults: () => readResults(file, { ...rest, captures: null })
  }
}

/** Reads the results a few at a time, and checks them. */
async function* readResults(file: string, part: FinishedPart): AsyncGenerator<readonly StoryResult[], void> {
  let texts: string[] = []
  let checked = 0

  const check = (items: readonly string[]): readonly StoryResult[] => {
    const results: StoryResult[] = items.map((text) => JSON.parse(text))
    const { run } = checkPart(file, { ...part, run: { ...part.run, results } }, checked)
    checked += items.length

    return run.results
  }

  const lists = takeLists({
    lists: [{ path: ["run", "results"], onItem: (text) => texts.push(text) }],
    dropped: [["plannedKeys"], ["captures"]],
    mostInItem: MOST_IN_RESULT,
    mostLeft: MOST_IN_REST
  })

  for await (const chunk of readText(file)) {
    lists.add(chunk)

    if (texts.length >= RESULTS_AT_ONCE) {
      const ready = texts
      texts = []
      yield check(ready)
    }
  }

  if (texts.length > 0) {
    yield check(texts)
  }
}

const readText = (file: string): AsyncIterable<string> =>
  createReadStream(file, { encoding: "utf8", highWaterMark: CHUNK_BYTES })

/** `from` is the place of the first result in the file, because the message counts from there. */
function checkPart(file: string, content: FinishedPart, from = 0): FinishedPart {
  const part = partSchema.safeParse(content)

  if (!part.success) {
    const place = from > 0 ? ` after the first ${from.toLocaleString("en")}` : ""

    throw new Error(`Refracto can't use the results${place} in ${file}.\n${z.prettifyError(part.error)}`)
  }

  return part.data
}

/** Whether every machine's part is there. Each one is in a folder with its number, such as `2-of-3`. */
export async function hasAllParts(dataDir: string): Promise<boolean> {
  const folders = (await collect(listPartFiles(dataDir))).map((file) => path.basename(path.dirname(file)))

  return folders.length > 0 && folders.length === Number(folders[0]!.split("-of-")[1])
}

export async function deleteParts(dataDir: string): Promise<void> {
  await rm(partsDirectory(dataDir), { recursive: true, force: true })
}

const listPartFiles = (dataDir: string) => listFiles(partsDirectory(dataDir), (name) => name === PART_FILE)

/** Lists files one after the other, because a run can have hundreds of thousands of images. */
async function* listFiles(directory: string, isWanted: (name: string) => boolean): AsyncGenerator<string, void> {
  try {
    for await (const entry of await opendir(directory, { recursive: true })) {
      if (entry.isFile() && isWanted(entry.name)) {
        yield path.join(entry.parentPath, entry.name)
      }
    }
  } catch (error) {
    if (!isMissing(error)) {
      throw error
    }
  }
}
