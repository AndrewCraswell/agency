import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import type { StoryFingerprints } from "../contracts/storyFingerprints.ts"
import { hashBytes } from "../hash.ts"

/*
 * Every story opens in the same page, `iframe.html`. One of its scripts has a list with a line for each story file, and
 * that line loads the scripts and styles that only this file needs. So what a story shows depends on two things: what the
 * page leads to without that list, and what the story's own line leads to.
 *
 * Vite puts a hash of the content into each file name. When one file changes, so do the names in every file that loads
 * it, even if nothing else is different. That is why two builds are compared by following the names to the content.
 */

/** Where Storybook's Vite builder puts everything that Vite has built. */
const ASSETS_DIR = "assets"
const TEXT_FILE = /\.(?:css|js|mjs)$/

/**
 * The hash in the name of a script or a style. Vite also gives those another one when only a file that they load has
 * changed. Other files keep their whole name, because it only changes with the file, and a story can show it.
 */
const NAME_HASH = /-(?=[\w-]{0,7}[A-Z\d_])[\w-]{8}(?=\.\w+$)/

/** The names of files to load early. Vite lists them once for each script, and then refers to them by number. */
const PRELOAD_TABLE = /__vite__mapDeps=\(i,m=__vite__mapDeps,d=\(m\.f\|\|\(m\.f=(\[[^\]]*\])\)\)\)=>i\.map\(i=>d\[i\]\)/
const PRELOAD_LIST = /__vite__mapDeps\(\[([\d,]*)\]\)/g

const indexSchema = z.object({
  entries: z.record(z.string(), z.looseObject({ id: z.string(), type: z.string(), importPath: z.string() }))
})

/** Some content, without the names of the built files in it, and those files in the order of their names. */
interface Part {
  hash: string
  files: readonly string[]
}

/** Fingerprints the stories of a Storybook that Vite built. Returns null for a build that doesn't look as expected. */
export async function fingerprintViteBuild(buildDir: string): Promise<StoryFingerprints | null> {
  const [page, index, assets, ownCode] = await Promise.all([
    readFile(path.join(buildDir, "iframe.html"), "utf8"),
    readFile(path.join(buildDir, "index.json"), "utf8"),
    readAssets(buildDir),
    // After a change to how this file reads a build, no fingerprint may match one from before.
    readFile(import.meta.filename, "utf8")
  ])

  const parsedIndex = indexSchema.safeParse(JSON.parse(index))

  if (!parsedIndex.success) {
    return null
  }

  const entries = Object.values(parsedIndex.data.entries)
  const texts = readTexts(assets)
  const list = texts && takeStoryList(texts, new Set(entries.map(({ importPath }) => importPath)))

  if (!list) {
    return null
  }

  const filesByName = Map.groupBy(assets.keys(), (file) => path.posix.basename(file))
  const fileName = matchFileNames(assets.keys())
  const parts = new Map<string, Part>()

  function readPart(text: string): Part {
    const files: string[] = []

    // A name that isn't found keeps the hash in it, too. At worst, the story is captured without need.
    const content = text.replaceAll(fileName, (name) => {
      const found = filesByName.get(name)
      files.push(...(found ?? []))

      return found && TEXT_FILE.test(name) ? name.replace(NAME_HASH, "-\0") : name
    })

    return { hash: hashBytes(content), files }
  }

  function loadPart(file: string): Part {
    const text = list!.texts.get(file)

    const part =
      parts.get(file) ?? (text === undefined ? { hash: hashBytes(assets.get(file)!), files: [] } : readPart(text))

    parts.set(file, part)

    return part
  }

  const pagePart = readPart(page)
  const shared = followFiles([pagePart], loadPart)

  const ownFiles = new Map(
    [...list.lines].map(([storyFile, line]) => [storyFile, followFiles([pagePart, readPart(line)], loadPart)] as const)
  )

  // Nobody knows who loads a file that no name leads to, so it counts for every story. Its path counts too, because a
  // story that puts the address together itself gets something else when two of these files change places.
  const reached = new Set([shared, ...ownFiles.values()].flatMap(({ files }) => [...files]))

  const unexplained = [...assets].flatMap(([file, bytes]) =>
    reached.has(file) ? [] : [[file, hashBytes(bytes)] as const]
  )

  const everyStory = hashBytes(
    JSON.stringify([
      ownCode,
      shared.hash,
      unexplained.toSorted(([left], [right]) => {
        if (left === right) {
          return 0
        }

        return left < right ? -1 : 1
      })
    ])
  )

  const importPaths = new Map(entries.map(({ id, importPath }) => [id, importPath]))

  return {
    shared: everyStory,
    stories: new Map(
      entries
        .filter(({ type }) => type === "story")
        .map((entry) => [
          entry.id,
          hashBytes(JSON.stringify([everyStory, ownFiles.get(entry.importPath)!.hash, entry]))
        ])
    ),
    // The page asks for the index, but it only uses the story's own entry.
    covers: (file) => file === "iframe.html" || file === "index.json" || assets.has(file),
    expects: (storyId, file) =>
      !reached.has(file) || ownFiles.get(importPaths.get(storyId) ?? "")?.files.has(file) === true
  }
}

async function readAssets(buildDir: string): Promise<Map<string, Uint8Array>> {
  const entries = await readdir(path.join(buildDir, ASSETS_DIR), { recursive: true, withFileTypes: true }).catch(
    () => []
  )

  const files = entries.filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name))

  const assets = await Promise.all(
    files.map(async (file) => {
      const name = path.relative(buildDir, file).split(path.sep).join("/")

      return [name, await readFile(file)] as const
    })
  )

  return new Map(assets)
}

/** Matches anything that could be the name of one of these files. */
function matchFileNames(files: Iterable<string>): RegExp {
  const endings = new Set(
    [...files].flatMap((file) => {
      const ending = path.posix.extname(file).slice(1)

      return /^\w+$/.test(ending) ? [ending] : []
    })
  )

  // Without the first part, it would start again at each letter of every word, and take ten times as long.
  return new RegExp(`(?<![\\w$@.~-])[\\w$@.~-]+\\.(?:${[...endings].join("|")})(?!\\w)`, "g")
}

/** Reads scripts and styles, with real names in place of the numbers for files to load early. */
function readTexts(assets: ReadonlyMap<string, Uint8Array>): Map<string, string> | null {
  const texts = new Map<string, string>()

  for (const [file, bytes] of assets) {
    if (TEXT_FILE.test(file)) {
      const text = namePreloads(new TextDecoder().decode(bytes))

      if (text === null) {
        return null
      }

      texts.set(file, text)
    }
  }

  return texts
}

function namePreloads(text: string): string | null {
  if (!text.includes("__vite__mapDeps")) {
    return text
  }

  const table = PRELOAD_TABLE.exec(text)
  const names = table && readNames(table[1]!)

  if (!table || !names) {
    return null
  }

  // A list with an unknown number stays as it is, so that it counts as unreadable below.
  const named = text.replace(table[0], "").replaceAll(PRELOAD_LIST, (whole, list: string) => {
    const numbers = list.split(",").filter(Boolean).map(Number)

    return numbers.every((number) => number in names) ? JSON.stringify(numbers.map((number) => names[number])) : whole
  })

  return named.includes("__vite__mapDeps") ? null : named
}

function readNames(json: string): string[] | null {
  try {
    return z.array(z.string()).safeParse(JSON.parse(json)).data ?? null
  } catch {
    return null
  }
}

/** Finds the list of story files, and takes each file's line out of it. */
function takeStoryList(
  texts: ReadonlyMap<string, string>,
  storyFiles: ReadonlySet<string>
): { lines: Map<string, string>; texts: Map<string, string> } | null {
  const keys = [...storyFiles].map((file) => ({ file, key: `${JSON.stringify(file)}:` }))
  const holders = [...texts].filter(([, text]) => keys.every(({ key }) => text.includes(key)))
  const [file, text] = holders[0] ?? []

  if (holders.length !== 1 || file === undefined || text === undefined) {
    return null
  }

  const places = keys
    .map(({ file: storyFile, key }) => {
      const start = text.indexOf(key)

      return { storyFile, start, end: findEndOfValue(text, start + key.length), isOnly: !text.includes(key, start + 1) }
    })
    .toSorted((a, b) => a.start - b.start)

  if (places.some(({ end, isOnly }) => end === null || !isOnly)) {
    return null
  }

  const lines = new Map<string, string>()
  let rest = ""
  let position = 0

  for (const { storyFile, start, end } of places) {
    lines.set(storyFile, text.slice(start, end!))
    rest += text.slice(position, start)
    position = text[end!] === "," ? end! + 1 : end!
  }

  return { lines, texts: new Map([...texts, [file, rest + text.slice(position)]]) }
}

/** Finds where a value in an object ends: at the next comma, or at the end of the object. */
function findEndOfValue(text: string, start: number): number | null {
  let depth = 0
  let quote: string | null = null

  for (let index = start; index < text.length; index += 1) {
    const character = text[index]!

    if (character === "\\") {
      index += 1
    } else if (quote !== null) {
      quote = character === quote ? null : quote
    } else if (`"'\``.includes(character)) {
      quote = character
    } else if ("([{".includes(character)) {
      depth += 1
    } else if (depth === 0 && ",}".includes(character)) {
      return index
    } else if (")]}".includes(character)) {
      depth -= 1
    }
  }

  return null
}

/** Follows names from one file to the next. Files count by content and by who loads them, whatever their names are. */
function followFiles(start: readonly Part[], load: (file: string) => Part) {
  const numbers = new Map<string, number>()
  const found: [hash: string, files: number[]][] = []

  function follow({ hash, files }: Part): void {
    const isFirstUse = files.map((file) => {
      const isNew = !numbers.has(file)
      numbers.set(file, numbers.get(file) ?? numbers.size)

      return isNew
    })

    found.push([hash, files.map((file) => numbers.get(file)!)])
    files.filter((_file, index) => isFirstUse[index]).forEach((file) => follow(load(file)))
  }

  start.forEach(follow)

  return { hash: hashBytes(JSON.stringify(found)), files: new Set(numbers.keys()) }
}
