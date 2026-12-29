import { plural } from "@better-apps/refracto/plural"
import type { Terminal } from "../terminal/terminal.ts"
import { IMPACT_COLUMNS, listIssueLines } from "./drawIssue.ts"
import { createPage, cut, wrap, type NextCommand, type Page } from "./page.ts"

/** An element that one component repeats says the same each time. */
const FEW_ELEMENTS = 3

/** Whether someone has to decide on it, someone ignored it, or it was there before. */
export type IssueState = "ignored" | "known" | "new"

export interface StoryIssue {
  title: string
  rule: string
  /** Such as "1.4.3 AA". */
  standard: string | null
  impact: string
  state: IssueState
  /** Why someone ignored it. Empty when nobody did. */
  reason: string
  /** The modes that have it, or null when all of them do. */
  onlyIn: string | null
  elements: readonly {
    html: string
    /** What the check says about it. */
    message: string
    contrast: { ratio: number; required: string; foreground: string; background: string } | null
  }[]
}

export interface StoryIssuesView {
  story: string
  /** Empty when nobody knows. */
  file: string
  /** When the run started, such as "2 hours ago". */
  age: string
  /** Why the check didn't finish. */
  problem: string | null
  /** What to say when there are no issues. */
  empty: string
  issues: readonly StoryIssue[]
  next: readonly NextCommand[]
}

/** Draws every accessibility issue of a story, and what is wrong with each element. */
export function drawStoryIssues(view: StoryIssuesView, terminal: Terminal): string {
  const { age, empty, file, issues, next, problem, story } = view
  const page = createPage(terminal)
  const { style } = page
  const fresh = issues.filter(({ state }) => state === "new").length
  const indent = style.hasColor && terminal.hasSymbols ? "    " : ""

  page.line()
  page.heading(story, fresh === 0 ? "" : style.tag(plural(fresh, "new issue"), "issues"))
  page.line(`${indent}${style.text(file, "dim")}`, page.size === "narrow" ? "" : style.text(age, "dim"))
  page.line()

  if (problem !== null) {
    page.sentence(`${style.text(style.symbols.wrong, "failed")} ${problem}`)
    page.line()
  } else if (issues.length === 0) {
    page.line(style.bold(empty))
    page.line()
  }

  for (const issue of issues) {
    drawIssue(page, issue, terminal)
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}

function drawIssue(page: Page, { elements, onlyIn, state, reason, ...issue }: StoryIssue, terminal: Terminal): void {
  const { line, style, width } = page
  const indent = " ".repeat(page.size === "narrow" ? 2 : IMPACT_COLUMNS)
  const shown = terminal.isInteractive ? elements.slice(0, FEW_ELEMENTS) : elements
  const add = (text: string) => wrap(text, width - indent.length).forEach((part) => line(`${indent}${part}`))

  const addDim = (text: string) =>
    wrap(text, width - indent.length).forEach((part) => line(`${indent}${style.text(part, "dim")}`))

  const lines = listIssueLines(page, { ...issue, html: "", elements: 1, boxes: [], onlyIn: null })
  // The last line is for one element, and here each one has more to say.
  lines.slice(0, -1).forEach((parts) => line(...parts))

  if (onlyIn !== null) {
    addDim(`Only in ${onlyIn}`)
  }

  if (state !== "new") {
    const label = state === "known" ? "Also on the main branch" : "Ignored"
    addDim(reason === "" ? label : `${label}: ${reason}`)
  }

  for (const [index, { html, message, contrast }] of shown.entries()) {
    if (index > 0) {
      line()
    }

    line(`${indent}${style.text(cut(html, width - indent.length, style.symbols.more), "next")}`)

    if (contrast) {
      const { ratio, required, foreground, background } = contrast
      add(`${style.bold(`${ratio}:1`)}, needs ${required}`)
      add(`${foreground} on ${background}`)
    } else {
      add(message)
    }
  }

  if (shown.length < elements.length) {
    line()
    line(`${indent}${style.text(plural(elements.length - shown.length, "more element"), "dim")}`)
  }
}
