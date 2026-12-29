import type { NamedState } from "../nameState.ts"
import { cut, measure, type Page } from "./page.ts"

/** A longer branch would leave no room for the title. */
const MOST_NAME_COLUMNS = 24

const GAP = "  "

/** With less room, a title says nothing, so every run gets two lines. */
const FEWEST_TITLE_COLUMNS = 16

/** A run in the dashboard. */
export interface ListedRun {
  /** The number of its pull request, such as `#142`, or else its branch. */
  name: string
  title: string
  /** Empty when nobody knows. */
  author: string
  /** Such as "2 hours ago". */
  age: string
  /** Left out where a heading says it. */
  state?: NamedState
}

export interface RunColumns {
  name: number
  title: number
  author: number
  age: number
}

const nameState = ({ state }: ListedRun) => (state ? `${state.symbol ? "* " : ""}${state.label}` : "")

/** The title gives way when a line is too long. */
export function measureColumns(runs: readonly ListedRun[], width: number): RunColumns {
  const longest = (read: (run: ListedRun) => string) => Math.max(0, ...runs.map((run) => measure(read(run))))

  const name = Math.min(
    MOST_NAME_COLUMNS,
    longest((run) => run.name)
  )

  const author = longest((run) => run.author)
  const age = longest((run) => run.age)
  const state = longest(nameState)
  const others = name + author + age + GAP.length * 3 + (state > 0 ? state + GAP.length : 0)

  return {
    name,
    title: Math.min(
      longest((run) => run.title),
      width - others
    ),
    author,
    age
  }
}

/** Draws one run on a line, or on two where there is too little room. One that needs nobody is less bright. */
export function drawRunLine({ style, size, line }: Page, run: ListedRun, columns: RunColumns): void {
  const { name, title, author, age, state } = run

  const fit = (text: string, room: number) => {
    const shown = cut(text, room, style.symbols.more)

    return shown + " ".repeat(Math.max(0, room - measure(shown)))
  }

  const emphasize = state ? (text: string) => text : style.bold
  const mark = state?.symbol ? `${style.symbols[state.symbol]} ` : ""
  const end = state ? style.text(`${mark}${state.label}`, state.tone) : ""
  const start = `${style.bold(fit(name, columns.name))}${GAP}`

  if (size === "narrow" || columns.title < Math.min(measure(title), FEWEST_TITLE_COLUMNS)) {
    line(`${start}${emphasize(title)}`)
    const details = style.text([author, age].filter(Boolean).join(", "), "dim")
    // The state comes first, because the end of the line can be cut.
    line(`${" ".repeat(columns.name)}${GAP}${end && `${end}${GAP}`}${details}`)

    return
  }

  const details = style.text(`${fit(author, columns.author)}${GAP}${end ? fit(age, columns.age) : age}`, "dim")
  line(`${start}${emphasize(fit(title, columns.title))}${GAP}${details}${end && `${GAP}${end}`}`)
}
