import { hashBytes } from "../../hash.ts"

/** A file of a finished Storybook, or one of the modules in it. */
export interface Piece {
  /** Stays the same when only the hashes in the names of other files changed. */
  hash: string
  /** The names of the pieces that this one leads to, in the order it mentions them. */
  uses: readonly string[]
}

/** A list that the page takes the current story from. */
export interface StoryList {
  storyFiles: readonly string[]
  /** The list with its lines, which are not in the piece with its name. A story can load any other one from it. */
  whole: Piece
}

/** A finished Storybook, taken apart. */
export interface FinishedStorybook {
  /** What every story starts with. */
  page: Piece
  /** What each story file adds to that. */
  storyFiles: ReadonlyMap<string, Piece>
  pieces: ReadonlyMap<string, Piece>
  storyLists: ReadonlyMap<string, StoryList>
  /** The files that only hold modules, with the names of those. The modules count, and not the file. */
  modulesByFile: ReadonlyMap<string, readonly string[]>
  /** Scripts that load modules on their own, such as those of web workers. Nothing says which modules they use. */
  otherStarts: readonly string[]
  /** Says what it means that nothing leads to these pieces: they count for every story, or the build isn't understood. */
  judgeUnused(this: void, names: readonly string[]): { everyStory: readonly string[] } | { reason: string }
}

/** A piece, and everything that it leads to. */
export interface PieceGroup {
  hash: string
  /** Numbers the pieces by when they were found, by their names. */
  numbers: ReadonlyMap<string, number>
}

/** The hash that bundlers put into the name of a file. It changes with the content, and with that of the files it loads. */
const NAME_HASH = /-(?=[\w-]{0,7}[A-Z\d_])[\w-]{8}(?=\.\w+$)|[.-][\da-f]{8,}(?=\.)/g

export const TEXT_FILE = /\.(?:css|js|mjs)$/

/** Finds the names of files in a text, and returns it without the hashes in them. */
export function readNames(files: Iterable<string>): (text: string) => { content: string; files: string[] } {
  const paths = [...files]
  const filesByName = Map.groupBy(paths, (file) => file.slice(file.lastIndexOf("/") + 1))

  const endings = new Set(
    [...filesByName.keys()].flatMap((name) => {
      const ending = name.slice(name.lastIndexOf(".") + 1)

      return /^\w+$/.test(ending) ? [ending] : []
    })
  )

  // Without the first part, it would start again at each letter of every word, and take ten times as long.
  const fileName = new RegExp(`(?<![\\w$@.~-])[\\w$@.~-]+\\.(?:${[...endings].join("|")})(?!\\w)`, "g")

  return (text) => {
    const found: string[] = []

    const content = text.replaceAll(fileName, (name) => {
      const matches = filesByName.get(name)
      found.push(...(matches ?? []))

      // Only scripts and styles get another name when a file that they load changes. A story can show the name of any
      // other file. A name that isn't found keeps its hash, too. At worst, the story is captured without need.
      return matches && TEXT_FILE.test(name) ? name.replaceAll(NAME_HASH, "-\0") : name
    })

    return { content, files: found }
  }
}

/**
 * Follows names from one piece to the next. Pieces count by content and by who uses them. The `known` ones only count as
 * something to refer to.
 */
export function followPieces(
  start: readonly Piece[],
  load: (name: string) => Piece,
  known: ReadonlyMap<string, number> = new Map()
): PieceGroup {
  const numbers = new Map<string, number>()
  const found: [hash: string, uses: number[]][] = []
  const queue = [...start]
  // They are in the order of their numbers, but some can be missing.
  const firstNumber = ([...known.values()].at(-1) ?? -1) + 1

  // The list grows while this goes through it.
  for (const { hash, uses } of queue) {
    const usedNumbers = uses.map((name) => {
      const number = known.get(name) ?? numbers.get(name)

      if (number !== undefined) {
        return number
      }

      const next = firstNumber + numbers.size
      numbers.set(name, next)
      queue.push(load(name))

      return next
    })

    found.push([hash, usedNumbers])
  }

  return { hash: hashBytes(JSON.stringify(found)), numbers }
}
