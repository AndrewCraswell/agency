import type { Terminal } from "../terminal/terminal.ts"
import { drawRows, measureRows } from "./drawRows.ts"
import { createPage, type NextCommand } from "./page.ts"

/** The names start below the text, and not below its sign. */
const INDENT = "  "

export interface ChangeView {
  /** What was saved. */
  title: string
  /** Who or what it was about. */
  items: readonly { name: string; detail: string }[]
  next: readonly NextCommand[]
}

/** Says what a command changed in the dashboard. */
export function drawChange({ title, items, next }: ChangeView, terminal: Terminal): string {
  const page = createPage(terminal)
  const { style } = page
  const rows = items.map(({ name, detail }) => ({ name, details: [detail], isWhole: true }))

  page.line()
  page.sentence(`${style.text(style.symbols.done, "good")} ${style.bold(title)}`)
  const below = { ...page, width: page.width - INDENT.length, line: (text = "") => page.line(`${INDENT}${text}`) }
  drawRows(below, rows, measureRows(rows))
  page.line()
  page.next(next)

  return page.lines.join("\n").trimEnd()
}
