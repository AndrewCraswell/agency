import type { Terminal } from "../terminal/terminal.ts"
import { drawRows, measureRows, type Row } from "./drawRows.ts"
import { createPage, type NextCommand } from "./page.ts"

export interface FoundView {
  project: string
  /** Why the results aren't what someone asked for. Empty when they are. */
  note: string
  groups: readonly {
    title: string
    rows: readonly Row[]
    /** How many there are besides these. */
    more: number
  }[]
  next: readonly NextCommand[]
}

/** Draws what a search found, one kind after the other. */
export function drawFound({ project, note, groups, next }: FoundView, terminal: Terminal): string {
  const page = createPage(terminal)
  const { style } = page

  page.line()
  page.heading(project)
  page.line()

  if (note !== "") {
    page.sentence(note)
    page.line()
  }

  for (const { title, rows, more } of groups) {
    page.line(style.text(title, "new"))
    drawRows(page, rows, measureRows(rows))

    if (more > 0) {
      page.line(`${style.bold(String(more))} ${style.text("more", "dim")}`)
    }

    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}
