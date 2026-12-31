import { z } from "zod"
import { hashBytes } from "../../hash.ts"
import type { FinishedFiles, FinishedStorybook } from "./buildReader.ts"
import { readNames, type Piece } from "./pieces.ts"
import { findEndOfValue, findNextCode } from "./scriptText.ts"
import { hasIndirectImport, storyExports } from "./storyExports.ts"

/*
 * Vite writes a file for each story file, and more for what several of them share. One script has a list with a line for each
 * story file, and that line loads the scripts and styles that only this file needs. All of it is in one folder.
 */

const ASSETS_DIR = "assets/"

/** The names of files to load early. Vite lists them once for each script, and then refers to them by number. */
const PRELOAD_TABLE = /__vite__mapDeps=\(i,m=__vite__mapDeps,d=\(m\.f\|\|\(m\.f=(\[[^\]]*\])\)\)\)=>i\.map\(i=>d\[i\]\)/

/** A module of another bundler: `(e,t,n)=>{…}`. What loads a story file never gets anything. */
const HAS_PARAMETERS = /^(?:\(\s*)?(?:async\b\s*)?(?:[\w$]+\s*=>|(?:function\b\s*[\w$]*\s*)?\(\s*[^()\s])/
const PRELOAD_LIST = /__vite__mapDeps\(\[([\d,]*)\]\)/g

/** Takes apart a build that has a file for each story file. Returns null when it doesn't look as expected. */
export async function readFileForEachStory(build: FinishedFiles): Promise<FinishedStorybook | null> {
  const assets = build.files.filter((file) => file.startsWith(ASSETS_DIR))
  const texts = nameAllPreloads(assets, build.texts)
  const list = texts && takeStoryList(texts, build.storyFiles)

  if (!list) {
    return null
  }

  const read = readNames(assets)
  const otherFiles = await build.hashFiles(assets.filter((file) => !list.texts.has(file)))

  const readPiece = (text: string): Piece => {
    const { content, files } = read(text)

    return { hash: hashBytes(content), uses: files }
  }

  const pieces = new Map<string, Piece>([
    ...[...list.texts].map(([file, text]) => [file, readPiece(text)] as const),
    ...[...otherFiles].map(([file, hash]) => [file, { hash, uses: [] }] as const)
  ])

  // A computed import or an escaped specifier can refer back to a story without spelling its file name.
  const indirectImports = new Set<string>()

  // Parse the original script. Substituting preload names can leave fragments that are no longer valid JavaScript.
  for (const file of list.texts.keys()) {
    if (/\.m?js$/.test(file) && hasIndirectImport(build.texts.get(file)!)) {
      indirectImports.add(file)
    }
  }

  return {
    page: readPiece(build.page),
    storyFiles: new Map([...list.lines].map(([storyFile, line]) => [storyFile, readPiece(line)])),
    pieces,
    splitStories(file, names, dependencies) {
      const line = list.lines.get(file)

      if (!line || names.size < 2) {
        return null
      }

      const imports = [...line.matchAll(/\bimport\(\s*(["\x60\x27])\.\/([\w.-]+\.m?js)\1\s*\)/g)]

      if (imports.length !== 1) {
        return null
      }

      const module = ASSETS_DIR + imports[0]![2]
      const code = list.texts.get(module)

      if (!code || !readPiece(line).uses.includes(module)) {
        return null
      }

      // A helper that imports this module can read a sibling export without a local reference to its name.
      for (const dependency of dependencies) {
        if (indirectImports.has(dependency) || pieces.get(dependency)!.uses.includes(module)) {
          return null
        }
      }

      const parts = storyExports(code, names, (text) => read(text).content)

      return parts && { module, ...parts }
    },
    // Nobody knows who loads such a file.
    findForEveryStory: (names) => ({ everyStory: names })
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
        isOnly: !text.includes(key, start + 1),
        isModule: HAS_PARAMETERS.test(text.slice(findNextCode(text, start + key.length)))
      }
    })
    .toSorted((a, b) => a.start - b.start)

  if (places.some(({ end, isOnly, isModule }) => end === null || !isOnly || isModule)) {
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
