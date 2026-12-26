import { z } from "zod"
import { hashBytes } from "../../hash.ts"
import { readNames, type FinishedStorybook, type Piece } from "./pieces.ts"
import { findEndOfValue } from "./scriptText.ts"

/*
 * Vite writes a file for each story file, and more for what several of them share. One script has a list with a line for each
 * story file, and that line loads the scripts and styles that only this file needs. All of it is in one folder.
 */

const ASSETS_DIR = "assets/"

/** The names of files to load early. Vite lists them once for each script, and then refers to them by number. */
const PRELOAD_TABLE = /__vite__mapDeps=\(i,m=__vite__mapDeps,d=\(m\.f\|\|\(m\.f=(\[[^\]]*\])\)\)\)=>i\.map\(i=>d\[i\]\)/

/** Loads a story file that is already there, because something else needs it as well. */
const NOTHING_TO_LOAD = /^"[^"\n]*":\s*(?:async\s*)?\(\)\s*=>\s*Promise\.resolve\(\)/
const PRELOAD_LIST = /__vite__mapDeps\(\[([\d,]*)\]\)/g

/** Takes apart a build that has a file for each story file. Returns null when it doesn't look as expected. */
export async function readFileForEachStory(options: {
  page: string
  files: readonly string[]
  /** The scripts and styles, by path. */
  texts: ReadonlyMap<string, string>
  storyFiles: ReadonlySet<string>
  hashFiles(this: void, files: readonly string[]): Promise<ReadonlyMap<string, string>>
}): Promise<FinishedStorybook | null> {
  const assets = options.files.filter((file) => file.startsWith(ASSETS_DIR))
  const texts = nameAllPreloads(assets, options.texts)
  const list = texts && takeStoryList(texts, options.storyFiles)

  if (!list) {
    return null
  }

  const read = readNames(assets)
  const otherFiles = await options.hashFiles(assets.filter((file) => !list.texts.has(file)))

  const readPiece = (text: string): Piece => {
    const { content, files } = read(text)

    return { hash: hashBytes(content), uses: files }
  }

  const lines = [...list.lines].map(([storyFile, line]) => [storyFile, readPiece(line), line] as const)

  // A line that loads nothing can be the code of a story, in a build that keeps many modules in one file.
  if (lines.some(([, { uses }, line]) => uses.length === 0 && !NOTHING_TO_LOAD.test(line))) {
    return null
  }

  return {
    page: readPiece(options.page),
    storyFiles: new Map(lines.map(([storyFile, piece]) => [storyFile, piece])),
    wholeLists: new Map(),
    pieces: new Map([
      ...[...list.texts].map(([file, text]) => [file, readPiece(text)] as const),
      ...[...otherFiles].map(([file, hash]) => [file, { hash, uses: [] }] as const)
    ]),
    modulesByFile: new Map(),
    // Nobody knows who loads such a file.
    judgeUnused: (names) => ({ everyStory: names })
  }
}

/** Puts real names in place of the numbers for files to load early. */
function nameAllPreloads(
  assets: readonly string[],
  texts: ReadonlyMap<string, string>
): ReadonlyMap<string, string> | null {
  const named = new Map<string, string>()

  for (const file of assets) {
    const text = texts.get(file)
    const namedText = text === undefined ? undefined : namePreloads(text)

    if (namedText === null) {
      return null
    }

    if (namedText !== undefined) {
      named.set(file, namedText)
    }
  }

  return named
}

function namePreloads(text: string): string | null {
  if (!text.includes("__vite__mapDeps")) {
    return text
  }

  const table = PRELOAD_TABLE.exec(text)
  const names = table && readList(table[1]!)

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

function readList(json: string): string[] | null {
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

      return {
        storyFile,
        start,
        end: findEndOfValue(text, start + key.length),
        isOnly: !text.includes(key, start + 1)
      }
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
