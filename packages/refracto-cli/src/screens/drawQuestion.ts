import type { Terminal } from "../terminal/terminal.ts"
import { drawKeys } from "./drawSetup.ts"
import { createPage } from "./page.ts"

export interface QuestionView {
  /** Such as "Remove Lydia Bauer from Contoso?". */
  title: string
  /** What happens then. */
  detail: string
  /** What the key does that agrees. */
  action: string
}

/** Asks before something that nobody can undo. */
export function drawQuestion({ title, detail, action }: QuestionView, terminal: Terminal): string[] {
  const page = createPage(terminal)
  const { style } = page

  page.line()
  page.sentence(style.bold(title))
  page.sentence(detail)
  page.line()
  drawKeys(page, [
    ["Y", action],
    ["Esc", "Cancel"]
  ])

  return [...page.lines]
}
