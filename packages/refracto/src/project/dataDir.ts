import path from "node:path"
import { fileExists, writeFileSafely } from "../adapters/files.ts"

/** Where Refracto keeps its files, inside the project. */
export const DATA_DIR = ".refracto"

/** The last Storybook that Refracto built or downloaded. */
export const STORYBOOK_DIR = `${DATA_DIR}/storybook`

/** Keeps everything except the approved baselines out of git. */
export async function ignoreLocalData(): Promise<void> {
  const file = path.join(DATA_DIR, ".gitignore")

  if (!(await fileExists(file))) {
    await writeFileSafely(file, ["cache/", "images/", "parts/", "runs/", "storybook/", ""].join("\n"))
  }
}
