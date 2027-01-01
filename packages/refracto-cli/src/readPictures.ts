import { readFile } from "node:fs/promises"
import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { readPng } from "@better-apps/refracto/engine/pngFiles"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { exportPictures, type PicturePlaces } from "./exportPicture.ts"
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
export async function readPictures(result: StoryResult, places: PicturePlaces): Promise<StoryPictures> {
  const looks = findLooks(result)
  const isUnchanged = result.outcome.status === "captured" && result.outcome.visual.status === "unchanged"

  const files = await exportPictures(places, result, !isUnchanged)
  const read = async (file: string | null) => (file ? readPng(await readFile(file)) : null)
  const [before, after, difference] = await Promise.all([read(files.before), read(files.after), read(files.difference)])

  return {
    before,
    after,
    difference,
    files: [files.before, files.after, files.difference].filter((file) => file !== null),
    isBeforeMissing: !isUnchanged && looks.before !== null && before === null
  }
}
