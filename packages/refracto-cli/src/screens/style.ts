import type { Terminal } from "../terminal/terminal.ts"
import { mixSpectrum, paint } from "./paint.ts"

/** What a color says. Each terminal has its own colors for them. */
export type Tone =
  | "strong"
  | "dim"
  | "failed"
  | "issues"
  | "changed"
  | "new"
  | "good"
  | "next"
  | "off"
  | "key"
  | "logoBlue"
  | "logoViolet"

type Palette = Readonly<Record<Tone, string>>

const DARK: Palette = {
  strong: "#FFFFFF",
  dim: "#8189A6",
  failed: "#FF7D8B",
  issues: "#F58BDC",
  changed: "#FFC861",
  new: "#5CC8FF",
  good: "#5FDDA0",
  next: "#B09CFF",
  off: "#272D49",
  key: "#262C49",
  logoBlue: "#2899F5",
  logoViolet: "#A06CF0"
}

const LIGHT: Palette = {
  strong: "#0B1020",
  dim: "#667091",
  failed: "#C2263A",
  issues: "#B12A94",
  changed: "#8A5A00",
  new: "#0B66B5",
  good: "#0B7A4B",
  next: "#6A45D6",
  off: "#E3E7F3",
  key: "#E9ECF7",
  logoBlue: "#1A83DE",
  logoViolet: "#8A4FE0"
}

/** Areas of color on white are lighter than text, which has to stay readable. */
const LIGHT_AREAS: Palette = {
  ...LIGHT,
  failed: "#FF6B7B",
  issues: "#E879CC",
  changed: "#FFB938",
  new: "#3DB5F5",
  good: "#35C486"
}

/** The numbers of the 16 colors, for text. For an area behind text, each is 10 higher. */
const BASIC: Readonly<Record<Tone, number>> = {
  strong: 39,
  dim: 90,
  failed: 91,
  issues: 95,
  changed: 93,
  new: 96,
  good: 92,
  next: 96,
  off: 90,
  key: 90,
  logoBlue: 94,
  logoViolet: 95
}

/** With 16 colors, the spectrum has four bands. */
const BASIC_SPECTRUM = [96, 94, 95, 91]

/** Text on an area of color is dark in every theme, because the colors are bright. */
const INK = "#0D1020"

const SYMBOLS = {
  done: "✓",
  failed: "×",
  wrong: "✗",
  next: "❯",
  dot: "■",
  area: "▀",
  line: "━",
  rule: "─",
  more: "…",
  up: "↑",
  down: "↓",
  back: "←",
  forward: "→"
}

const LETTERS = {
  done: "*",
  failed: "x",
  wrong: "x",
  next: ">",
  dot: "",
  area: "#",
  line: "#",
  rule: "-",
  more: "...",
  up: "K",
  down: "J",
  back: "P",
  forward: "N"
}

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
const LETTER_SPINNER = ["-", "\\", "|", "/"]

export interface Style {
  symbols: typeof SYMBOLS
  hasColor: boolean
  bold(this: void, text: string): string
  text(this: void, text: string, tone: Tone): string
  /** Colors blocks and lines, which can be lighter than text. */
  area(this: void, text: string, tone: Tone): string
  /** A word on an area of color. Without color, only the word. */
  tag(this: void, text: string, tone: Tone): string
  /** The name of a key to press. */
  key(this: void, name: string): string
  /** Colors one character of the spectrum. `place` goes from 0 to 1. */
  spectrum(this: void, character: string, place: number): string
  spinner(this: void, tick: number): string
}

const reset = "\u001B[0m"
const wrapCode = (code: string, text: string) => `\u001B[${code}m${text}${reset}`
const plain = (text: string) => text

export function createStyle({ background, colors, hasSymbols, isInteractive }: Terminal): Style {
  const spinners = hasSymbols ? SPINNER : LETTER_SPINNER
  const symbols = hasSymbols ? SYMBOLS : LETTERS
  const spinner = (tick: number) => spinners[tick % spinners.length]!
  const bold = (text: string) => (colors === "none" && !isInteractive ? text : wrapCode("1", text))

  if (colors === "none") {
    return {
      symbols,
      hasColor: false,
      bold,
      text: (text, tone) => (tone === "strong" ? bold(text) : text),
      area: plain,
      tag: plain,
      key: (name) => bold(`[${name}]`),
      spectrum: plain,
      spinner
    }
  }

  if (colors === "basic") {
    return {
      symbols,
      hasColor: true,
      bold,
      text: (text, tone) => (tone === "strong" ? bold(text) : wrapCode(String(BASIC[tone]), text)),
      area: (text, tone) => wrapCode(String(BASIC[tone]), text),
      // Many terminals draw bold black as gray, which nobody can read here.
      tag: (text, tone) => wrapCode(`30;${BASIC[tone] + 10}`, ` ${text} `),
      key: (name) => wrapCode(`1;97;${BASIC.key + 10}`, ` ${name} `),
      spectrum: (character, place) =>
        wrapCode(
          String(BASIC_SPECTRUM[Math.min(BASIC_SPECTRUM.length - 1, Math.floor(place * BASIC_SPECTRUM.length))]),
          character
        ),
      spinner
    }
  }

  const palette = background === "light" ? LIGHT : DARK
  const areas = background === "light" ? LIGHT_AREAS : DARK
  // White text would disappear on a light background that the terminal doesn't tell about.
  const strong = background === null ? bold : (text: string) => paint(text, palette.strong, { bold: true })

  return {
    symbols,
    hasColor: true,
    bold: strong,
    text: (text, tone) => (tone === "strong" ? strong(text) : paint(text, palette[tone])),
    area: (text, tone) => paint(text, areas[tone]),
    tag: (text, tone) => paint(` ${text} `, INK, { bold: true, behind: areas[tone] }),
    key: (name) =>
      paint(` ${name} `, background === "light" ? LIGHT.strong : DARK.strong, { bold: true, behind: areas.key }),
    spectrum: (character, place) => paint(character, mixSpectrum(place)),
    spinner
  }
}
