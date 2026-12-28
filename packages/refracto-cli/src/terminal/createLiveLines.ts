import { DELETE_TEMPORARY_PICTURES } from "./drawPicture.ts"

/** What a screen needs of a terminal to write to it. */
export interface TextOutput {
  write(this: void, text: string): boolean
}

export interface LiveLines {
  /** Shows these lines in the place of the ones before. Only those that changed are written again. */
  update(this: void, lines: readonly string[]): void
  /** Takes the lines away. What follows starts in their place. */
  clear(this: void): void
}

/** Keeps the last lines of a terminal up to date. Nothing else may write to it until they are cleared. */
export function createLiveLines(output: TextOutput): LiveLines {
  let shown: readonly string[] = []

  return {
    update(lines) {
      if (lines.length < shown.length) {
        output.write(moveUp(shown.length - lines.length, true))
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
    clear() {
      const hasPictures = shown.some((line) => line.includes("\u001B_G"))
      output.write(`${hasPictures ? DELETE_TEMPORARY_PICTURES : ""}${moveUp(shown.length, true)}`)
      shown = []
    }
  }
}

function moveUp(rows: number, isDeleting: boolean): string {
  return rows === 0 ? "" : `\u001B[${rows}A${isDeleting ? "\u001B[J" : ""}`
}
