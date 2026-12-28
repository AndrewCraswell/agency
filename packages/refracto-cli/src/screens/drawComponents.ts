import type { Terminal } from "../terminal/terminal.ts"
import { drawRows, measureRows, type Row } from "./drawRows.ts"
import { createPage, type NextCommand } from "./page.ts"

export interface ComponentsView {
  project: string
  /** The components in the groups of the Storybook. */
  groups: readonly { name: string; components: readonly Row[] }[]
  /** What there is to say when the list is empty. */
  empty: string
  next: readonly NextCommand[]
}

/** Draws the components of a project. */
export function drawComponents({ project, groups, empty, next }: ComponentsView, terminal: Terminal): string {
  const page = createPage(terminal)
  const { style } = page
  const columns = measureRows(groups.flatMap(({ components }) => components))

  page.line()
  page.heading(project)
  page.line()

  for (const { name, components } of groups) {
    if (name !== "") {
      page.line(style.text(name, "new"))
    }

    drawRows(page, components, columns)
    page.line()
  }

  if (groups.length === 0) {
    page.line(style.bold(empty))
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}
