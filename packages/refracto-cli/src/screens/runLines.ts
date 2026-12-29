import type { NamedState } from "../nameState.ts"
import { drawDetails, pad } from "./drawDetails.ts"
import { cut, measure, type Page } from "./page.ts"

/** A longer branch would leave no room for the title. */
const MOST_NAME_COLUMNS = 24

const GAP = "  "

/** With less room, a title says nothing, so the details of every run go below it. */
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

/** The title goes on in further lines when a line is too long. */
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

/** Draws one run on a line, or its details below it where there is too little room. One that needs nobody is less bright. */
export function drawRunLine(page: Page, run: ListedRun, columns: RunColumns): void {
  const { style, size, split, line, width } = page
  const { name, title, author, age, state } = run
  const emphasize = state ? (text: string) => text : style.bold
  const mark = state?.symbol ? `${style.symbols[state.symbol]} ` : ""
  const marks = state ? [{ label: `${mark}${state.label}`, tone: state.tone }] : []
  const start = `${style.bold(pad(cut(name, columns.name, style.symbols.more), columns.name))}${GAP}`
  const indent = " ".repeat(columns.name + GAP.length)

  if (size === "narrow" || columns.title < Math.min(measure(title), FEWEST_TITLE_COLUMNS)) {
    const hasRoom = width - indent.length >= FEWEST_TITLE_COLUMNS
    const below = hasRoom ? indent : GAP

    if (!hasRoom) {
      split(name, width).forEach((part) => line(style.bold(part)))
    }

    for (const [index, part] of split(title, width - below.length).entries()) {
      line(`${hasRoom && index === 0 ? start : below}${emphasize(part)}`)
    }

    drawDetails(page, below, marks, [author, age])

    return
  }

  const [first = "", ...others] = split(title, columns.title)
  const end = marks.map(({ label, tone }) => `${GAP}${style.text(label, tone)}`).join("")
  const details = style.text(`${pad(author, columns.author)}${GAP}${end ? pad(age, columns.age) : age}`, "dim")
  line(`${start}${emphasize(pad(first, columns.title))}${GAP}${details}${end}`)
  others.forEach((part) => line(`${indent}${emphasize(part)}`))
}
