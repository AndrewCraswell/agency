import type { Terminal } from "../terminal/terminal.ts"
import { createPage, cut, measure, type Page } from "./page.ts"

/** The newest ones. The dashboard has the others. */
const MOST_RUNS = 5

/** A longer branch would leave no room for the title. */
const MOST_NAME_COLUMNS = 24

const GAP = "  "

/** A run in the dashboard. */
export interface HomeRun {
  /** The number of its pull request, such as `#142`, or else its branch. */
  name: string
  title: string
  /** Empty when nobody knows. */
  author: string
  /** Such as "2 hours ago". */
  age: string
}

export interface HomeView {
  project: string
  /** The person and their organization. */
  person: string
  /** The runs that need a review, the newest first. */
  waiting: readonly HomeRun[]
  /** The runs that are still taking pictures. */
  capturing: readonly HomeRun[]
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
      runs.forEach((run) => drawRun(page, run, columns))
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

interface Columns {
  name: number
  title: number
  author: number
}

/** The title gives way when a line is too long. */
function measureColumns(runs: readonly HomeRun[], width: number): Columns {
  const longest = (read: (run: HomeRun) => string) => Math.max(0, ...runs.map((run) => measure(read(run))))

  const name = Math.min(
    MOST_NAME_COLUMNS,
    longest((run) => run.name)
  )

  const author = longest((run) => run.author)
  const others = name + author + longest((run) => run.age) + GAP.length * 3

  return {
    name,
    title: Math.min(
      longest((run) => run.title),
      width - others
    ),
    author
  }
}

function drawRun({ style, size, line }: Page, { name, title, author, age }: HomeRun, columns: Columns): void {
  const fit = (text: string, room: number) => {
    const shown = cut(text, room, style.symbols.more)

    return shown + " ".repeat(Math.max(0, room - measure(shown)))
  }

  const start = `${style.bold(fit(name, columns.name))}${GAP}`

  if (size === "narrow") {
    line(`${start}${style.bold(title)}`)
    line(`${" ".repeat(columns.name)}${GAP}${style.text([author, age].filter(Boolean).join(", "), "dim")}`)

    return
  }

  const details = style.text(`${fit(author, columns.author)}${GAP}${age}`, "dim")
  line(`${start}${style.bold(fit(title, columns.title))}${GAP}${details}`)
}
