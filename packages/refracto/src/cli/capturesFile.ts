import { readFile } from "node:fs/promises"
import path from "node:path"
import { writeFileSafely } from "../adapters/files.ts"
import type { SavedCaptures } from "../engine/storySelection.ts"
import { savedCapturesSchema } from "./partSchema.ts"

const fileIn = (dataDir: string) => path.join(dataDir, "cache", "captures.json")

/** Keeps what the last full run captured, for `--only-changed`. */
export function writeCaptures(dataDir: string, captures: SavedCaptures): Promise<void> {
  return writeFileSafely(fileIn(dataDir), `${JSON.stringify(captures)}\n`)
}

/** Returns null when there are none, or when another version of Refracto wrote them. Every story is captured then. */
export async function readCaptures(dataDir: string): Promise<SavedCaptures | null> {
  const content = await readFile(fileIn(dataDir), "utf8").catch(() => null)

  try {
    return content === null ? null : (savedCapturesSchema.safeParse(JSON.parse(content)).data ?? null)
  } catch {
    return null
  }
}
