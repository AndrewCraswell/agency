import { drawPicture, type PictureSize } from "../terminal/drawPicture.ts"
import type { Pixels } from "../terminal/scalePicture.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { createStyle, type Style } from "./style.ts"

/** The empty columns on each side. */
const MARGIN = 3

/** Below this, everything goes below each other. */
const NARROW_COLUMNS = 60

/** From here on, a story has room for a large picture and three lines. */
const WIDE_COLUMNS = 100

const COLOR_CODE = new RegExp(`${String.fromCodePoint(27)}\\[[\\d;]*m`, "g")

const CHARACTERS = new Intl.Segmenter()

/** Characters that take two columns, such as Chinese ones and most emoji. */
const WIDE_CHARACTER =
  /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]|\p{Emoji_Presentation}/u

/** Something to run next, and why. The reason is empty when the command says it all. */
export interface NextCommand {
  command: string
  reason: string
}

interface PlacedPicture extends PictureSize {
  /** Counted from the left margin. */
  column: number
  /** Counted from the first row of all these pictures. */
  row?: number
  picture: Pixels | null
  hasBorder?: boolean
  isWhole?: boolean
}

export interface Page {
  style: Style
  /** The columns between the margins. */
  width: number
  size: "narrow" | "normal" | "wide"
  /** How many lines the page has so far. */
  readonly height: number
  /** Adds a line. The right part ends at the right margin, and the left one gives way when both don't fit. */
  line(this: void, left?: string, right?: string): void
  /** Adds a sentence, on as many lines as it needs. */
  sentence(this: void, text: string): void
  /** Breaks something that people copy, such as an address. A file or another program gets it in one piece. */
  split(this: void, text: string, room: number): readonly string[]
  /**
   * Adds what the page is about, on as many lines as it needs. The right part goes below it where that saves a line, or
   * else beside its first one.
   */
  heading(this: void, title: string, right?: string): void
  /**
   * Adds pictures next to each other, with lines of text to the right of the last one or from `textColumn` on. A line has
   * to follow.
   */
  pictures(
    this: void,
    pictures: readonly PlacedPicture[],
    texts?: readonly ({ left: string; right?: string } | null)[],
    textColumn?: number
  ): void
  next(this: void, commands: readonly NextCommand[]): void
  readonly lines: readonly string[]
}

/** Pictures of a temporary page can be taken away again. */
export function createPage(terminal: Terminal, { isTemporary = false } = {}): Page {
  const style = createStyle(terminal)
  const margin = terminal.isInteractive ? MARGIN : 0
  const width = terminal.columns - margin * 2
  const lines: string[] = []
  // A picture is drawn from the line below it, once the space for it is there. So the window never scrolls in between.
  let picturesAbove = ""

  const add = (text: string) => {
    lines.push(`${picturesAbove}${text === "" ? "" : `${" ".repeat(margin)}${text}`}`)
    picturesAbove = ""
  }

  // Nothing is lost in a file or for another program.
  const fit = (text: string, room: number) => (terminal.isInteractive ? cut(text, room, style.symbols.more) : text)

  const align = (left: string, right: string, room: number) => {
    if (right === "") {
      return fit(left, room)
    }

    const shown = fit(left, room - measure(right) - 1)

    return `${shown}${" ".repeat(Math.max(1, room - measure(shown) - measure(right)))}${right}`
  }

  const line = (left = "", right = "") => add(align(left, right, width))
  const split = (text: string, room: number) => (terminal.isInteractive ? wrap(text, room) : [text])

  return {
    style,
    width,
    size: findSize(terminal.columns),
    lines,
    get height() {
      return lines.length
    },
    line,
    split,
    sentence(text) {
      for (const part of wrap(text, width)) {
        line(part)
      }
    },
    heading(title, right = "") {
      const hasLogo = style.hasColor && terminal.hasSymbols
      const logo = hasLogo ? `${style.area("▀", "logoBlue")}${style.area("▄", "logoViolet")}  ` : ""
      const indent = " ".repeat(measure(logo))
      const room = width - indent.length
      const whole = split(title, room)
      const beside = right === "" ? whole : split(title, room - measure(right) - 1)
      const isBelow = whole.length + 1 < beside.length
      const end = right && style.text(right, "dim")

      for (const [index, part] of (isBelow ? whole : beside).entries()) {
        line(`${index === 0 ? logo : indent}${style.bold(part)}`, index === 0 && !isBelow ? end : "")
      }

      if (isBelow) {
        line(`${indent}${end}`)
      }
    },
    pictures(pictures, texts = [], startOfText) {
      const total = Math.max(...pictures.map(({ row = 0, rows }) => row + rows))
      const last = pictures.at(-1)!

      const textColumn =
        startOfText ?? last.column + last.columns + (findSize(terminal.columns) === "wide" ? MARGIN : 2)

      const drawn = pictures.map(({ picture, row = 0, ...place }) => ({
        ...place,
        first: row,
        result: picture && drawPicture(picture, { ...place, isTemporary }, terminal)
      }))

      for (let row = 0; row < total; row += 1) {
        let text = ""

        for (const { column, columns, first, result, rows } of drawn) {
          if (row < first || row >= first + rows) {
            continue
          }

          const block = result && "lines" in result ? result.lines[row - first] : undefined
          text += " ".repeat(column - measure(text)) + (block ?? " ".repeat(columns))
        }

        const beside = texts[row]
        const aligned = beside ? align(beside.left, beside.right ?? "", width - textColumn) : ""
        add(aligned === "" ? text.trimEnd() : `${text}${" ".repeat(textColumn - measure(text))}${aligned}`)
      }

      for (const { column, first, result } of drawn) {
        if (result && "code" in result) {
          picturesAbove += `\u001B7\u001B[${total - first}A\u001B[${margin + column + 1}G${result.code}\u001B8`
        }
      }
    },
    next(commands) {
      const longest = Math.max(0, ...commands.map(({ command, reason }) => (reason === "" ? 0 : command.length)))
      const reasonColumn = findSize(terminal.columns) === "narrow" ? longest + 4 : Math.max(longest + 5, 34)

      for (const { command, reason } of commands) {
        const sign = `${style.text(style.symbols.next, "next")} `
        const hasRoom = reason !== "" && (!terminal.isInteractive || reasonColumn + measure(reason) <= width)

        if (hasRoom) {
          line(
            `${sign}${style.bold(command)}${" ".repeat(reasonColumn - command.length - 2)}${style.text(reason, "dim")}`
          )
          continue
        }

        // Nobody can copy a command that is cut.
        split(command, width - 2).forEach((part, index) => line(`${index === 0 ? sign : "  "}${style.bold(part)}`))
      }
    }
  }
}

function findSize(columns: number): Page["size"] {
  if (columns < NARROW_COLUMNS) {
    return "narrow"
  }

  return columns < WIDE_COLUMNS ? "normal" : "wide"
}

/** Counts the columns that a text takes, without its colors. */
export function measure(text: string): number {
  return splitCharacters(text.replaceAll(COLOR_CODE, "")).reduce(
    (sum, character) => sum + measureCharacter(character),
    0
  )
}

/** An emoji or a letter with an accent can be several signs in the text, but it is one on the screen. */
function splitCharacters(text: string): string[] {
  return Array.from(CHARACTERS.segment(text), ({ segment }) => segment)
}

function measureCharacter(character: string): number {
  return WIDE_CHARACTER.test(character) ? 2 : 1
}

/** Cuts a text that is too long, and keeps its colors. */
export function cut(text: string, room: number, more: string): string {
  if (measure(text) <= room) {
    return text
  }

  let left = room - more.length
  let result = ""

  for (const part of text.split(new RegExp(`(${COLOR_CODE.source})`))) {
    if (part.startsWith("\u001B")) {
      result += part
      continue
    }

    for (const character of splitCharacters(part)) {
      const columns = measureCharacter(character)

      if (columns > left) {
        return `${result}${more}\u001B[0m`
      }

      left -= columns
      result += character
    }
  }

  return result
}

/** Breaks a text into lines. A word that is longer than a line, such as a path, goes on in the next one. */
export function wrap(text: string, width: number): string[] {
  const lines = [""]

  for (const word of text.split(" ").flatMap((long) => splitWord(long, width))) {
    const line = lines.at(-1)!

    if (line === "") {
      lines[lines.length - 1] = word
    } else if (measure(line) + measure(word) + 1 <= width) {
      lines[lines.length - 1] = `${line} ${word}`
    } else {
      lines.push(word)
    }
  }

  return lines
}

/** Splits a word that is longer than a line, after a hyphen or slash if there is one near the end of the line. */
function splitWord(word: string, width: number): string[] {
  // Splitting could end a line within the code of a color.
  if (width < 2 || measure(word) <= width || word.includes("\u001B")) {
    return [word]
  }

  const characters = splitCharacters(word)
  let count = 0
  let columns = measureCharacter(characters[0]!)

  while (columns <= width) {
    count += 1
    columns += measureCharacter(characters[count]!)
  }

  const sign = characters.slice(0, count).findLastIndex((character) => character === "-" || character === "/") + 1
  const end = sign > count / 2 ? sign : count

  return [characters.slice(0, end).join(""), ...splitWord(characters.slice(end).join(""), width)]
}

/** Puts parts next to each other, on as many lines as they need. */
export function wrapParts(parts: readonly string[], width: number, gap: string): string[] {
  const lines: string[] = []

  for (const part of parts) {
    const line = lines.at(-1)

    if (line !== undefined && measure(line) + measure(gap) + measure(part) <= width) {
      lines[lines.length - 1] = `${line}${gap}${part}`
    } else {
      lines.push(part)
    }
  }

  return lines
}
