import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { hashBytes } from "../../hash.ts"
import type { FinishedFiles } from "./buildReader.ts"
import { TEXT_FILE } from "./pieces.ts"

/** The parts of Storybook around the page, which no story sees. */
const OUTSIDE_THE_PAGE = /^(?:sb-manager|sb-addons)\/|^(?:index\.html|index\.json|iframe\.html)$|\.map$/

/** Reads what the readers need of a build. Everything else is only read when a story can load it. */
export async function readFinishedFiles(
  buildDir: string,
  page: string,
  storyFiles: ReadonlySet<string>
): Promise<FinishedFiles> {
  const files = await listFiles(buildDir)

  const contents = await readFiles(
    buildDir,
    files.filter((file) => TEXT_FILE.test(file))
  )

  return {
    page,
    files,
    texts: new Map([...contents].map(([file, bytes]) => [file, new TextDecoder().decode(bytes)])),
    storyFiles,
    hashFiles: async (names) =>
      new Map([...(await readFiles(buildDir, names))].map(([file, bytes]) => [file, hashBytes(bytes)]))
  }
}

/** Lists what can be part of a story, with paths as in an address. */
async function listFiles(buildDir: string): Promise<string[]> {
  const entries = await readdir(buildDir, { recursive: true, withFileTypes: true })

  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(buildDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .filter((file) => !OUTSIDE_THE_PAGE.test(file))
}

async function readFiles(buildDir: string, files: readonly string[]): Promise<Map<string, Uint8Array>> {
  return new Map(
    await Promise.all(files.map(async (file) => [file, await readFile(path.join(buildDir, file))] as const))
  )
}
