import type { Terminal } from "../terminal/terminal.ts"
import type { RunOrigin } from "./drawStatus.ts"
import { createPage, type NextCommand } from "./page.ts"

export interface DecisionView {
  origin: RunOrigin
  /** What was saved. */
  title: string
  stories: readonly {
    story: string
    /** The modes or rules that the decision is about. */
    parts: readonly string[]
  }[]
  /** How the run stands now. */
  notes: readonly string[]
  next: readonly NextCommand[]
}

/** Draws what someone decided on in a run of the dashboard. */
export function drawDecision({ origin, title, stories, notes, next }: DecisionView, terminal: Terminal): string {
  const page = createPage(terminal)
  const { style } = page

  page.line()
  page.heading(origin.title, page.size === "narrow" ? "" : origin.age)
  page.line()
  page.line(`${style.text(style.symbols.done, "good")} ${style.bold(title)}`)

  for (const { story, parts } of stories) {
    if (page.size === "narrow") {
      page.line(`  ${story}`)
      parts.forEach((part) => page.line(`    ${style.text(part, "dim")}`))
    } else {
      page.line(`  ${story}  ${style.text(parts.join(", "), "dim")}`)
    }
  }

  page.line()

  for (const note of notes) {
    page.sentence(note)
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}
