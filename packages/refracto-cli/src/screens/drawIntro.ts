import { mixSpectrum, paint, paintPixels, type Pixel } from "./paint.ts"

const WHITE = "#FFFFFF"
const DIM = "#8189A6"

/** Two rounded squares that overlap. `b` is blue, `v` is violet, and `o` is where both are. */
const LOGO = [
  ".bbbbbb.....",
  "bbbbbbbb....",
  "bbbbbbbb....",
  "bbbbbbbb....",
  "bbbboooovvv.",
  "bbbboooovvvv",
  "bbbboooovvvv",
  ".bbboooovvvv",
  "....vvvvvvvv",
  "....vvvvvvvv",
  "....vvvvvvvv",
  ".....vvvvvv."
]

const LOGO_COLORS = new Map([
  ["b", "#2899F5"],
  ["v", "#A862E0"],
  ["o", "#6E8BFF"]
])

/** The word "refracto". */
const WORD = [
  "..................###.........................................",
  ".................####.........................................",
  ".................##..............................##...........",
  ".................##..............................##...........",
  "##.##...#####...#####..##.##...#####....#####...#####..#####..",
  "#####..#######..#####..#####...######..#######..#####.#######.",
  "###....##...##...##....###.........##..##...##...##...##...##.",
  "##.....#######...##....##......######..##........##...##...##.",
  "##.....#######...##....##.....#######..##........##...##...##.",
  "##.....##........##....##.....##...##..##...##...##...##...##.",
  "##.....#######...##....##.....#######..#######...####.#######.",
  "##......######...##....##......######...#####.....###..#####.."
]

export const LOGO_PIXELS = LOGO.map((row) => row.split("").map((pixel): Pixel => LOGO_COLORS.get(pixel) ?? null))

const BEAM_WIDTH = 8
const GAP = 4
const LOGO_WIDTH = 12
const WORD_WIDTH = 62

/** How many columns the intro needs. */
export const INTRO_WIDTH = BEAM_WIDTH + LOGO_WIDTH + GAP + WORD_WIDTH

/** The line of the beam of light that goes into the logo. */
const BEAM_LINE = 2

/** Shows the logo, which takes white light apart into the colors of the name. */
export function drawIntro(version: string): string {
  const logo = paintPixels(LOGO_PIXELS)

  const word = paintPixels(
    WORD.map((row) =>
      row.split("").map((pixel, column): Pixel => (pixel === "#" ? mixSpectrum(column / WORD_WIDTH) : null))
    )
  )

  const picture = logo.map((line, index) => {
    const beam = index === BEAM_LINE ? paint("▁".repeat(BEAM_WIDTH), WHITE) : " ".repeat(BEAM_WIDTH)

    return `${beam}${line}${" ".repeat(GAP)}${word[index] ?? ""}`
  })

  const title = "Visual tests for Storybook"
  const start = " ".repeat(BEAM_WIDTH + LOGO_WIDTH + GAP)
  const space = " ".repeat(WORD_WIDTH - title.length - version.length - 1)

  return [...picture, "", "", `${start}${paint(title, WHITE, { bold: true })}${space}${paint(version, DIM)}`].join("\n")
}
