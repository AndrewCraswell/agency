import { countPictureRows, FEWEST_PICTURE_ROWS, type Pixels } from "../terminal/scalePicture.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { drawRows, measureRows, type Row } from "./drawRows.ts"
import { createPage, cut, measure, type NextCommand, type Page } from "./page.ts"

const MOST_PICTURE_ROWS = 9
const PICTURE_GAP = 2

/** With fewer rows, there is only room for text. */
const LOW_ROWS = 18

export interface ComponentView {
  name: string
  /** The group in the Storybook. */
  kind: string
  marks: NonNullable<Row["marks"]>
  /** The first few stories, as they are approved. */
  pictures: readonly { label: string; picture: Pixels }[]
  stories: readonly Row[]
  /** The approved changes, the newest first. */
  changes: readonly Row[]
  next: readonly NextCommand[]
}

/** Draws what a component looks like, its stories, and how it changed. */
export function drawComponent(view: ComponentView, terminal: Terminal): string {
  const { changes, kind, marks, name, next, pictures, stories } = view
  const page = createPage(terminal)
  const { style } = page

  page.line()
  page.heading(name, kind)
  page.line()

  if (marks.length > 0) {
    page.line(marks.map(({ label, tone }) => style.text(label, tone)).join(style.text(", ", "dim")))
    page.line()
  }

  if (pictures.length > 0 && terminal.pictures !== null && terminal.rows >= LOW_ROWS) {
    drawPictures(page, pictures, terminal)
    page.line()
  }

  for (const [title, rows] of [
    ["Stories", stories],
    ["Changes", changes]
  ] as const) {
    if (rows.length > 0) {
      page.line(style.text(title, "new"))
      drawRows(page, rows, measureRows(rows))
      page.line()
    }
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}

function drawPictures(page: Page, pictures: ComponentView["pictures"], { character }: Terminal): void {
  const { line, size, style, width } = page
  const shown = size === "narrow" ? pictures.slice(0, 1) : pictures
  const columns = Math.floor((width - PICTURE_GAP * (shown.length - 1)) / shown.length)

  line(
    shown
      .map(({ label }) => cut(label, columns, style.symbols.more))
      .map((label, index) => (index === shown.length - 1 ? label : label + " ".repeat(columns - measure(label))))
      .join(" ".repeat(PICTURE_GAP))
  )

  page.pictures(
    shown.map(({ picture }, index) => ({
      picture,
      column: index * (columns + PICTURE_GAP),
      columns,
      rows: Math.max(FEWEST_PICTURE_ROWS, Math.min(MOST_PICTURE_ROWS, countPictureRows(picture, columns, character))),
      hasBorder: true,
      isWhole: true
    }))
  )
}
