import { plural } from "@better-apps/refracto/plural"
import type { Terminal } from "../terminal/terminal.ts"
import { listIssueLines, IMPACT_COLUMNS } from "./drawIssue.ts"
import { createPage, cut, measure, wrap, type NextCommand, type Page } from "./page.ts"

/** Enough to recognize where a problem comes from. */
const FEW_PLACES = 3

export interface ProblemOnScreen {
  rule: string
  title: string
  impact: string
  standard: string
  /** What passes, such as "Needs 4.5:1 or more". */
  need: string
  places: readonly { story: string; html: string; result: string }[]
}

export interface ProblemsView {
  project: string
  /** The worst first. */
  problems: readonly ProblemOnScreen[]
  /** Lists each story and its element, and not only the first few. */
  showsEveryPlace: boolean
  /** What a run would add. Empty when there is nothing. */
  waiting: string
  next: readonly NextCommand[]
}

/** Draws the accessibility issues of a project, each rule with the stories that break it. */
export function drawProblems(
  { project, problems, showsEveryPlace, waiting, next }: ProblemsView,
  terminal: Terminal
): string {
  const page = createPage(terminal)
  const { style } = page

  page.line()
  page.heading(project)
  page.line()

  for (const { places, need, ...problem } of problems) {
    const [title, ...others] = listIssueLines(page, { ...problem, html: "", elements: 1, boxes: [], onlyIn: null })
    // The last line is for an element, and here every story has its own.
    const lines = [title!, ...others.slice(0, -1)]
    lines.forEach((line) => page.line(...line))

    if (showsEveryPlace) {
      drawPlaces(page, need, places)
    } else {
      drawSummary(page, need, places)
    }

    page.line()
  }

  if (problems.length === 0) {
    page.line(`${style.text(style.symbols.done, "good")} ${style.bold("No open accessibility issues")}`)
    page.line()
  }

  if (waiting !== "") {
    page.sentence(waiting)
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}

const indentOf = ({ size }: Page) => " ".repeat(size === "narrow" ? 2 : IMPACT_COLUMNS)

function drawSummary(page: Page, need: string, places: ProblemOnScreen["places"]): void {
  const { line, style, width } = page
  const indent = indentOf(page)
  const named = places.slice(0, FEW_PLACES).map(({ story }) => story)
  const more = places.length - named.length
  const text = more > 0 ? `${named.join(", ")}, and ${plural(more, "more story", "more stories")}` : named.join(", ")
  wrap(need, width - indent.length).forEach((part) => line(`${indent}${style.text(part, "dim")}`))
  wrap(text, width - indent.length).forEach((part) => line(`${indent}${part}`))
}

function drawPlaces(page: Page, need: string, places: ProblemOnScreen["places"]): void {
  const { line, style, width } = page
  const indent = indentOf(page)
  wrap(need, width - indent.length).forEach((part) => line(`${indent}${style.text(part, "dim")}`))

  for (const { story, html, result } of places) {
    line()
    line(`${indent}${story}`, result)
    line(`${indent}${style.text(cut(html, width - measure(indent), style.symbols.more), "dim")}`)
  }
}
