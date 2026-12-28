import { measure } from "../screens/page.ts"
import { DELETE_TEMPORARY_PICTURES } from "./drawPicture.ts"
import type { WindowSize } from "./terminal.ts"

/** What a screen needs of a terminal to write to it. */
export interface TextOutput {
  write(this: void, text: string): boolean
}

export interface LiveLines {
  /** Shows these lines in the place of the ones before. Only those that changed are written again. */
  update(this: void, lines: readonly string[]): void
  /** Takes the lines away. What follows starts in their place. */
  clear(this: void): void
  /** Takes the lines away as well, because a window of another size moves them. The next update writes all of them. */
  resize(this: void, size: WindowSize): void
}

/** Pictures are between `ESC P` or `ESC _` and `ESC \`. The others move the cursor, or remember where it was. */
// eslint-disable-next-line no-control-regex -- The codes of a terminal start with one.
const PICTURES_AND_MOVES = /\u001B[P_].*?\u001B\\|\u001B\[[\d;?]*[A-Za-ln-z]|\u001B[78]/gs

/** Keeps the last lines of a terminal up to date. Nothing else may write to it until they are cleared. */
export function createLiveLines(output: TextOutput, firstSize: WindowSize): LiveLines {
  let size = firstSize
  let shown: readonly string[] = []

  function clear() {
    const hasPictures = shown.some((line) => line.includes("\u001B_G"))
    // In a narrower window, a line takes several rows.
    const rows = shown.reduce((sum, line) => sum + countRows(line, size.columns), 0)
    output.write(`${hasPictures ? DELETE_TEMPORARY_PICTURES : ""}${moveUp(rows)}`)
    shown = []
  }

  return {
    update(newest) {
      // The cursor can't get back to a line above the window, so only the last ones that fit are shown.
      const lines = newest.slice(-Math.max(1, size.rows - 1))

      if (lines.length < shown.length) {
        output.write(moveUp(shown.length - lines.length))
        shown = shown.slice(0, lines.length)
      }

      // The cursor is always below the last line.
      const changed = shown.flatMap((line, index) => {
        const distance = shown.length - index

        return line === lines[index] ? [] : [`\u001B[${distance}A\u001B[2K${lines[index]}\r\u001B[${distance}B`]
      })

      const added = lines.slice(shown.length).map((line) => `${line}\n`)
      output.write([...changed, ...added].join(""))
      shown = lines
    },
    clear,
    resize(newSize) {
      size = newSize
      clear()
    }
  }
}

function countRows(line: string, columns: number): number {
  return Math.max(1, Math.ceil(measure(line.replaceAll(PICTURES_AND_MOVES, "")) / columns))
}

/** Goes back to an earlier line, and deletes everything from there on. */
function moveUp(rows: number): string {
  return rows === 0 ? "" : `\u001B[${rows}A\u001B[J`
}
