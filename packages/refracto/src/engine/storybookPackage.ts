import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"
import { zstdCompress, zstdDecompress } from "node:zlib"
import { readSiteFile, toFileName, type ReadFile } from "./siteServer.ts"
import { readStories } from "./storybookBuild.ts"

/** Storybook's own window. A page with a story never loads any of it. */
const MANAGER = "sb-manager/"

/** Where a file belongs: in the finished Storybook, or among the files that define its stories. */
type Place = "site" | "source"

/** The list of files at the start of a package. Their content follows in the same order. */
type Contents = readonly (readonly [place: Place, file: string, bytes: number])[]

/** Holds the length of the list, so that a reader knows where the content starts. */
const LENGTH_BYTES = 4

/**
 * Puts a finished Storybook in one compressed file, together with the source of its tests. The same Storybook always gives
 * the same bytes, so it only has to be sent once.
 */
export async function packStorybook(
  buildDir: string,
  projectDir: string
): Promise<{ bytes: Uint8Array; siteFiles: readonly string[] }> {
  const entries = await readdir(buildDir, { recursive: true, withFileTypes: true })

  const siteFiles = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(buildDir, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, "/"))
    .filter((file) => !file.startsWith(MANAGER))

  const tested = (await readStories(buildDir)).flatMap(({ file, hasTest }) => (file && hasTest ? [file] : []))

  const files = await Promise.all([
    ...siteFiles.toSorted().map((file) => readInto("site", file, readFile(path.join(buildDir, file)))),
    ...[...new Set(tested)].toSorted().map((file) => readInto("source", file, readSiteFile(projectDir, file)))
  ])

  const found = files.filter((file) => file.bytes !== null)
  const contents: Contents = found.map(({ place, file, bytes }) => [place, file, bytes?.byteLength ?? 0])
  const list = Buffer.from(JSON.stringify(contents))
  const length = Buffer.alloc(LENGTH_BYTES)
  length.writeUInt32LE(list.byteLength)

  return {
    bytes: await promisify(zstdCompress)(Buffer.concat([length, list, ...found.flatMap(({ bytes }) => bytes ?? [])])),
    siteFiles: found.flatMap(({ place, file }) => (place === "site" ? [file] : []))
  }
}

async function readInto(place: Place, file: string, reading: Promise<Uint8Array | null>) {
  return { place, file, bytes: await reading }
}

/** Reads a package without writing any of it to a disk. */
export async function unpackStorybook(
  packed: Uint8Array
): Promise<{ siteFiles: ReadonlyMap<string, Uint8Array>; readSiteFile: ReadFile; readSource: ReadFile }> {
  const bytes = await promisify(zstdDecompress)(packed)
  const listEnd = LENGTH_BYTES + bytes.readUInt32LE()
  const contents: Contents = JSON.parse(bytes.toString("utf8", LENGTH_BYTES, listEnd))
  const files: Record<Place, Map<string, Uint8Array>> = { site: new Map(), source: new Map() }
  let position = listEnd

  for (const [place, file, length] of contents) {
    files[place].set(file, bytes.subarray(position, position + length))
    position += length
  }

  return {
    siteFiles: files.site,
    readSiteFile: async (file) => files.site.get(toFileName(file)) ?? null,
    readSource: async (file) => files.source.get(file) ?? null
  }
}
