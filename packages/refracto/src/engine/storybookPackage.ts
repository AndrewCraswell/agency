import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"
import { zstdCompress, zstdDecompress } from "node:zlib"
import { once, partition } from "es-toolkit"
import type { LaterFiles } from "../contracts/captureFarm.ts"
import { hashBytes } from "../hash.ts"
import { readSiteFile, toFileName, type ReadFile } from "./siteServer.ts"
import { readStories } from "./storybookBuild.ts"

/**
 * What a page with a story doesn't load by itself: Storybook's own window with its add-ons, source maps, and what a bundler
 * says about the build. It can be more than all the rest. A story's code could still ask for one of these files.
 */
const SELDOM_LOADED = /^(?:sb-manager|sb-addons)\/|^preview-stats\.json$|\.map$/

/**
 * Where a file belongs: in the finished Storybook, or among the files that define its stories. One that comes "later" is also
 * in the Storybook, but its content is in the second package.
 */
type Place = "site" | "source" | "later"

const NOTHING = new Uint8Array()

/** The list of files at the start of a package. Their content follows in the same order. */
type Contents = readonly (readonly [place: Place, file: string, bytes: number])[]

interface PackedFile {
  place: Place
  file: string
  bytes: Uint8Array
}

/** Holds the length of the list, so that a reader knows where the content starts. */
const LENGTH_BYTES = 4

/**
 * Puts a finished Storybook in one compressed file, together with the source of its tests. The same Storybook always gives
 * the same bytes, so it only has to be sent once. Hardly any page needs the files in `later`, so nobody has to wait for them.
 */
export async function packStorybook(
  buildDir: string,
  projectDir: string
): Promise<{ bytes: Uint8Array; siteFiles: readonly string[]; later: LaterFiles }> {
  const entries = await readdir(buildDir, { recursive: true, withFileTypes: true })

  const names = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(buildDir, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, "/"))
    .toSorted()

  const [laterNames, siteNames] = partition(names, (file) => SELDOM_LOADED.test(file))
  const tested = (await readStories(buildDir)).flatMap(({ file, hasTest }) => (file && hasTest ? [file] : []))
  const readBuilt = (file: string) => readFile(path.join(buildDir, file))
  const readingLater = readAll("site", laterNames, readBuilt)

  async function packFirst() {
    const files = await Promise.all([
      readAll("site", siteNames, readBuilt),
      readAll("source", [...new Set(tested)].toSorted(), (file) => readSiteFile(projectDir, file))
    ])

    return pack([...files.flat(), ...laterNames.map((file) => ({ place: "later", file, bytes: NOTHING }) as const)])
  }

  async function nameLater() {
    const hashes = (await readingLater).map(({ file, bytes }) => [file, hashBytes(bytes)])

    return hashBytes(JSON.stringify(hashes))
  }

  const [bytes, name] = await Promise.all([packFirst(), nameLater()])

  return { bytes, siteFiles: siteNames, later: { name, pack: async () => pack(await readingLater) } }
}

async function readAll(
  place: Place,
  files: readonly string[],
  read: (file: string) => Promise<Uint8Array | null>
): Promise<PackedFile[]> {
  const contents = await Promise.all(files.map(async (file) => ({ place, file, bytes: await read(file) })))

  return contents.flatMap(({ bytes, ...file }) => (bytes ? [{ ...file, bytes }] : []))
}

function pack(files: readonly PackedFile[]): Promise<Uint8Array> {
  const contents: Contents = files.map(({ place, file, bytes }) => [place, file, bytes.byteLength])
  const list = Buffer.from(JSON.stringify(contents))
  const length = Buffer.alloc(LENGTH_BYTES)
  length.writeUInt32LE(list.byteLength)

  return promisify(zstdCompress)(Buffer.concat([length, list, ...files.map(({ bytes }) => bytes)]))
}

/** Reads a package without writing any of it to a disk. Calls `readLater` when a page asks for one of the later files. */
export async function unpackStorybook(
  packed: Uint8Array,
  readLater: (this: void) => Promise<Uint8Array | null>
): Promise<{ siteFiles: ReadonlyMap<string, Uint8Array>; readSiteFile: ReadFile; readSource: ReadFile }> {
  const { later, site, source } = await unpack(packed)

  const unpackLater = once(async () => {
    const bytes = await readLater()

    return bytes && (await unpack(bytes)).site
  })

  return {
    siteFiles: site,
    async readSiteFile(file) {
      const name = toFileName(file)
      const files = later.has(name) ? await unpackLater() : site

      return files?.get(name) ?? null
    },
    readSource: async (file) => source.get(file) ?? null
  }
}

async function unpack(packed: Uint8Array): Promise<Record<Place, Map<string, Uint8Array>>> {
  const bytes = await promisify(zstdDecompress)(packed)
  const listEnd = LENGTH_BYTES + bytes.readUInt32LE()
  const contents: Contents = JSON.parse(bytes.toString("utf8", LENGTH_BYTES, listEnd))
  const files: Record<Place, Map<string, Uint8Array>> = { site: new Map(), source: new Map(), later: new Map() }
  let position = listEnd

  for (const [place, file, length] of contents) {
    files[place].set(file, bytes.subarray(position, position + length))
    position += length
  }

  return files
}
