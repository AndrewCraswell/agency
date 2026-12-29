import type { Terminal } from "../terminal/terminal.ts"
import { drawRows, measureRows, type Row } from "./drawRows.ts"
import { createPage, type NextCommand } from "./page.ts"

export interface RowGroup {
  /** Empty for a list without groups. */
  name: string
  rows: readonly Row[]
  /** What there is to say when only this group is empty. */
  empty?: string
}

export interface GroupsView {
  /** What the list is about, such as a project. */
  title: string
  /** What that belongs to. */
  right?: string
  groups: readonly RowGroup[]
  /** What there is to say when the whole list is empty. */
  empty: string
  next: readonly NextCommand[]
}

/** Draws a list in groups, such as the components of a project. */
export function drawGroups({ title, right = "", groups, empty, next }: GroupsView, terminal: Terminal): string {
  const page = createPage(terminal)
  const { style } = page

  page.line()
  page.heading(title, right)
  page.line()

  // Rows of one kind share their columns.
  const kinds = Map.groupBy(groups, ({ rows }) => rows[0]?.details.length ?? 0)

  for (const { name, rows, empty: nothing = "" } of groups) {
    if (name !== "") {
      page.line(style.text(name, "new"))
    }

    if (rows.length === 0) {
      page.line(style.text(nothing, "dim"))
    }

    const alike = kinds.get(rows[0]?.details.length ?? 0) ?? []
    drawRows(page, rows, measureRows(alike.flatMap((group) => group.rows)))
    page.line()
  }

  if (groups.length === 0) {
    page.line(style.bold(empty))
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}
