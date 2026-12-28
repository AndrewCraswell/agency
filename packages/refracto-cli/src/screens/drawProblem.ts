import type { Terminal } from "../terminal/terminal.ts"
import { createPage, measure, wrap } from "./page.ts"

export interface ProblemView {
  message: string
  /** The command that helps, when there is one. */
  next: string | null
  /** What that command is good for. */
  nextReason: string | null
}

/** The first sentence says what happened. The rest says what it means. */
const FIRST_SENTENCE = /^(.+?[.?!])(?:\s+(.*))?$/s

/** Draws why a command stopped, for people. */
export function drawProblem({ message, next, nextReason }: ProblemView, terminal: Terminal): string {
  const page = createPage(terminal)
  const { style } = page
  const [, title = message, rest = ""] = FIRST_SENTENCE.exec(message.trim()) ?? []
  const mark = style.tag(style.symbols.failed, "failed")
  const indent = " ".repeat(measure(mark) + 1)
  const wrapAll = (text: string) => text.split("\n").flatMap((line) => wrap(line, page.width - indent.length))

  page.line()

  for (const [index, line] of wrapAll(title.replace(/\.$/, "")).entries()) {
    page.line(`${index === 0 ? `${mark} ` : indent}${style.bold(line)}`)
  }

  for (const line of rest === "" ? [] : wrapAll(rest)) {
    page.line(`${indent}${line}`)
  }

  if (next) {
    page.line()
    page.next([{ command: next, reason: nextReason ?? "" }])
  }

  return page.lines.join("\n")
}
