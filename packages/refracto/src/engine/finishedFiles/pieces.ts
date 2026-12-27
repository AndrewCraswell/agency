import { hashBytes } from "../../hash.ts"

/** A file of a finished Storybook, or one of the modules in it. */
export interface Piece {
  /** Stays the same when only the hashes in the names of other files changed. */
  hash: string
  /** The names of the pieces that this one leads to, in the order it mentions them. */
  uses: readonly string[]
}

/** A piece, and everything that it leads to. */
export interface PieceGroup {
  hash: string
  /** Numbers the pieces by when they were found, by their names. */
  numbers: ReadonlyMap<string, number>
}

/** The hash that bundlers put into the name of a file. It changes with the content, and with that of the files it loads. */
const NAME_HASH = /-(?=[\w-]{0,7}[A-Z\d_])[\w-]{8}(?=\.\w+$)|[.-][\da-f]{8,}(?=\.)/g

const NAME_CHARACTER = /[\w$@.~-]/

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

  const nameEnd = new RegExp(`\\.(?:${[...endings].join("|")})(?!\\w)`, "g")

  return (text) => {
    const found: string[] = []
    let content = ""
    let copied = 0

    for (const [start, end] of findFileNames(text, nameEnd)) {
      const name = text.slice(start, end)
      const matches = filesByName.get(name)
      found.push(...(matches ?? []))

      // Only scripts and styles get another name when a file that they load changes. A story can show the name of any
      // other file. A name that isn't found keeps its hash, too. At worst, the story is captured without need.
      if (matches && TEXT_FILE.test(name)) {
        content += text.slice(copied, start) + name.replaceAll(NAME_HASH, "-\0")
        copied = end
      }
    }

    return { content: content + text.slice(copied), files: found }
  }
}

/**
 * Finds where the names of files start and end. Looks for the ends first, because a script has far fewer of them than words
 * that could be the start of a name.
 */
function findFileNames(text: string, nameEnd: RegExp): [start: number, end: number][] {
  const places: [start: number, end: number][] = []
  let lastEnd = 0

  for (const { 0: ending, index } of text.matchAll(nameEnd)) {
    let start = index

    while (start > lastEnd && NAME_CHARACTER.test(text[start - 1]!)) {
      start -= 1
    }

    const end = index + ending.length

    if (start === lastEnd && places.length > 0) {
      // It goes on after an ending, as in `card.js.txt`.
      places.at(-1)![1] = end
    } else if (start < index) {
      places.push([start, end])
    } else {
      continue
    }

    lastEnd = end
  }

  return places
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
