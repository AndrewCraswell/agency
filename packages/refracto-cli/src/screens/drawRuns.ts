import type { Terminal } from "../terminal/terminal.ts"
import { createPage, type NextCommand } from "./page.ts"
import { drawRunLine, measureColumns, type ListedRun } from "./runLines.ts"

export interface RunsView {
  project: string
  /** The runs that need a review, the newest first. */
  waiting: readonly ListedRun[]
  /** The runs that are still taking pictures. */
  capturing: readonly ListedRun[]
  /** All other ones. Each says how it ended. */
  done: readonly ListedRun[]
  /** What there is to say when the list is empty. */
  empty: string
  /** Says that the search stopped before it had enough runs. Empty when it didn't. */
  note: string
  next: readonly NextCommand[]
}

/** Draws the runs of a project, sorted by what they need. */
export function drawRuns(view: RunsView, terminal: Terminal): string {
  const { project, waiting, capturing, done, empty, note, next } = view
  const page = createPage(terminal)
  const { style } = page

  const sections = [
    { title: "Needs a review", tone: "changed", runs: waiting },
    { title: "Taking pictures", tone: "new", runs: capturing },
    { title: "Done", tone: "good", runs: done }
  ] as const

  const columns = measureColumns([...waiting, ...capturing, ...done], page.width)

  page.line()
  page.heading(project)
  page.line()

  for (const { title, tone, runs } of sections) {
    if (runs.length > 0) {
      page.line(style.bold(style.text(title, tone)))
      runs.forEach((run) => drawRunLine(page, run, columns))
      page.line()
    }
  }

  if (sections.every(({ runs }) => runs.length === 0)) {
    page.line(style.bold(empty))
    page.line()
  }

  if (note !== "") {
    page.sentence(note)
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}

/** Draws the line that shows that a command waits for the dashboard. */
export function drawAsking(what: string, tick: number, terminal: Terminal): string[] {
  const page = createPage(terminal, { isTemporary: true })
  const { style } = page

  page.line()
  page.line(`${style.text(style.spinner(tick), "new")} ${what}`)

  return [...page.lines]
}
