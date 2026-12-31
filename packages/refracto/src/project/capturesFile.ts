import { readFile } from "node:fs/promises"
import path from "node:path"
import { isDeepStrictEqual } from "node:util"
import { writeFileSafely } from "../adapters/files.ts"
import type { SavedCaptures } from "../engine/storySelection.ts"
import { savedCapturesSchema } from "./partSchema.ts"

const fileIn = (dataDir: string) => path.join(dataDir, "cache", "captures.json")

/** Keeps what the last full run captured, for `--only-changed`. */
export function writeCaptures(dataDir: string, captures: SavedCaptures): Promise<void> {
  return writeFileSafely(fileIn(dataDir), encodeCaptures(captures))
}

/** Returns null when there are none, or when another version of Refracto wrote them. Every story is captured then. */
export async function readCaptures(dataDir: string): Promise<SavedCaptures | null> {
  const content = await readFile(fileIn(dataDir), "utf8").catch(() => null)

  try {
    const saved: unknown = content === null ? null : JSON.parse(content)
    const captures = savedCapturesSchema.safeParse(saved).data

    // The schema drops what it doesn't know, which could be the reason to capture a story again.
    return captures && isDeepStrictEqual(captures, saved) ? captures : null
  } catch {
    return null
  }
}

/** Write the cache a few stories at a time, even when it travels inside a part. */
export async function* encodeCaptures(captures: SavedCaptures | null) {
  if (!captures) {
    yield "null"

    return
  }

  const { stories, ...shared } = captures
  let chunk = JSON.stringify(shared).slice(0, -1) + ',"stories":{'
  let separator = ""

  for (const key in stories) {
    if (Object.hasOwn(stories, key)) {
      chunk += separator + JSON.stringify(key) + ":" + JSON.stringify(stories[key])
      separator = ","

      if (chunk.length >= 65536) {
        yield chunk
        chunk = ""
      }
    }
  }

  yield chunk + "}}"
}
