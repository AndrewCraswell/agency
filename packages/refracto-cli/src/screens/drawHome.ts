import type { Terminal } from "../terminal/terminal.ts"
import { createPage } from "./page.ts"
import { drawRunLine, measureColumns, type ListedRun } from "./runLines.ts"

/** The newest ones. The dashboard has the others. */
const MOST_RUNS = 5

export interface HomeView {
  project: string
  /** The person and their organization. */
  person: string
  /** The runs that need a review, the newest first. */
  waiting: readonly ListedRun[]
  /** The runs that are still taking pictures. */
  capturing: readonly ListedRun[]
  hasRuns: boolean
  /** Where the dashboard shows all runs. */
  address: string
}

/** Draws what waits in the project of a folder. */
export function drawHome(view: HomeView, terminal: Terminal): string {
  const { project, person, waiting, capturing, hasRuns, address } = view
  const page = createPage(terminal)
  const { style } = page
  const isNarrow = page.size === "narrow"

  const sections = [
    { title: "Needs your review", tone: "changed", runs: waiting.slice(0, MOST_RUNS) },
    { title: "Taking pictures", tone: "new", runs: capturing.slice(0, MOST_RUNS) }
  ] as const

  const columns = measureColumns(
    sections.flatMap(({ runs }) => runs),
    page.width
  )

  page.line()
  page.heading(project, isNarrow ? "" : person)

  if (isNarrow) {
    page.line(`${style.hasColor && terminal.hasSymbols ? "    " : ""}${style.text(person, "dim")}`)
  }

  page.line()

  if (waiting.length === 0) {
    page.line(
      hasRuns
        ? `${style.text(style.symbols.done, "good")} ${style.bold("Nothing needs your review")}`
        : style.bold("This project has no runs yet")
    )
    page.line()
  }

  for (const { title, tone, runs } of sections) {
    if (runs.length > 0) {
      page.line(style.bold(style.text(title, tone)))
      page.line()
      runs.forEach((run) => drawRunLine(page, run, columns))
      page.line()
    }
  }

  page.line(style.text(isNarrow ? "All runs:" : `All runs: ${address}`, "dim"))

  if (isNarrow) {
    page.sentence(address)
  }

  page.line()
  page.next([{ command: "refracto --help", reason: "See every command" }])

  return page.lines.join("\n")
}
