import { plural } from "@better-apps/refracto/plural"
import type { Terminal } from "../terminal/terminal.ts"
import { LOGO_PIXELS } from "./drawIntro.ts"
import { createPage, wrap, type NextCommand } from "./page.ts"
import { mixSpectrum, paintPixels, type Pixel } from "./paint.ts"

export interface ReviewEndView {
  title: string
  /** Everything passes now. */
  isDone: boolean
  /** How many pictures. */
  approved: number
  rejected: number
  /** The stories whose accessibility issues were ignored, and why. */
  ignored: readonly { id: string; reason: string }[]
  /** The stories whose accessibility issues were rejected. */
  rejectedIssues: number
  /** How many decisions nobody made yet. */
  left: number
  next: readonly NextCommand[]
}

const WHITE = "#FFFFFF"
const GRAY = "#8189A6"
const LOGO_COLUMN = 8
const LIGHT_COLUMN = 21

/** How many columns further to the right the light gets one pixel higher and lower. */
const STEP_COLUMNS = 15

/** The two rows in the middle, where the white light goes in and the colors come out. */
const MIDDLE = 5.5

const PICTURE_COLUMNS = 100

/** Draws what someone decided in a review, and what is left. */
export function drawReviewEnd(view: ReviewEndView, terminal: Terminal): string {
  const { approved, ignored, isDone, left, next, rejected, rejectedIssues, title } = view
  const page = createPage(terminal)
  const { style } = page
  const hasPicture = isDone && terminal.colors === "full" && terminal.hasSymbols && terminal.columns >= PICTURE_COLUMNS

  page.line()

  if (isDone) {
    page.line(style.bold(approved + ignored.length > 0 ? "Everything is reviewed" : "Nothing left to review"))
  } else {
    page.heading(title, left > 0 ? `${left} left` : "")
  }

  page.line()

  const done = style.text(style.symbols.done, "good")
  const wrong = style.text(style.symbols.wrong, "failed")

  if (approved > 0) {
    page.line(`${done} Approved ${plural(approved, "picture")}`)
  }

  for (const { id, reason } of ignored) {
    const text = `Ignored the accessibility issues of ${style.bold(id)}`

    if (page.size === "narrow") {
      wrap(text, page.width - 2).forEach((part, index) => page.line(`${index === 0 ? done : " "} ${part}`))
    } else {
      page.line(`${done} ${text}`, style.text(reason, "dim"))
    }
  }

  if (rejected > 0) {
    page.line(`${wrong} Rejected ${plural(rejected, "picture")}`)
  }

  if (rejectedIssues > 0) {
    page.line(`${wrong} Rejected the accessibility issues of ${plural(rejectedIssues, "story", "stories")}`)
  }

  if (next.length > 0) {
    if (page.lines.at(-1) !== "") {
      page.line()
    }

    page.next(next)
  }

  const text = page.lines.join("\n").trimEnd()

  return hasPicture ? `\n${drawLight(terminal)}\n${text}` : text
}

/** Draws the logo, which takes white light apart into its colors, up to the edge of the window. */
function drawLight({ background, columns }: Terminal): string {
  const beam = background === "light" ? GRAY : WHITE

  const rows = LOGO_PIXELS.map((logo, row) =>
    Array.from({ length: columns }, (_pixel, column): Pixel => {
      if (column < LOGO_COLUMN) {
        return row === Math.floor(MIDDLE) ? beam : null
      }

      if (column < LOGO_COLUMN + logo.length) {
        return logo[column - LOGO_COLUMN]!
      }

      // From the middle row to the edge of the light.
      const reach = 1 + (column - LIGHT_COLUMN) / STEP_COLUMNS
      const distance = row - MIDDLE

      return column >= LIGHT_COLUMN && Math.abs(distance) < reach
        ? mixSpectrum(Math.min(1, Math.max(0, 0.5 + distance / reach / 2)))
        : null
    })
  )

  return paintPixels(rows).join("\n")
}
