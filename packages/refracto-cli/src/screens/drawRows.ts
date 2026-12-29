import { cut, measure, type Page } from "./page.ts"
import type { Tone } from "./style.ts"

const GAP = "  "

/** With less room, a name says nothing, so its details go below it. */
const FEWEST_NAME_COLUMNS = 24

/** Something in a list. */
export interface Row {
  name: string
  /** Every row has the same ones. An empty one leaves its place free. */
  details: readonly string[]
  /** What someone should know about it, such as that it waits for a review. */
  marks?: readonly { label: string; tone: Tone }[]
  /** For something that people copy, such as an address. It goes on in the next line, because a part of it is no use. */
  isWhole?: boolean
}

export type RowColumns = readonly number[]

/** Measures the name and each detail. Lists that belong together share their columns. */
export function measureRows(rows: readonly Row[]): RowColumns {
  const count = Math.max(0, ...rows.map(({ details }) => details.length))

  return [
    Math.max(0, ...rows.map(({ name }) => measure(name))),
    ...Array.from({ length: count }, (_, index) =>
      Math.max(0, ...rows.map(({ details }) => measure(details[index] ?? "")))
    )
  ]
}

/** Draws each row on a line, or on two where there is too little room. */
export function drawRows({ line, size, split, style, width }: Page, rows: readonly Row[], columns: RowColumns): void {
  const fit = (text: string, room: number) => {
    const shown = cut(text, room, style.symbols.more)

    return shown + " ".repeat(Math.max(0, room - measure(shown)))
  }

  const [longest = 0, ...detailColumns] = columns
  const marksOf = ({ marks = [] }: Row) => marks.map(({ label }) => label).join(", ")
  const others = [...detailColumns.filter((room) => room > 0), Math.max(0, ...rows.map((row) => measure(marksOf(row))))]
  const room = width - others.reduce((sum, column) => sum + (column > 0 ? column + GAP.length : 0), 0)
  const isNarrow = size === "narrow" || room < Math.min(longest, FEWEST_NAME_COLUMNS)

  for (const row of rows) {
    const { name, details, marks = [], isWhole = false } = row
    const end = marks.map(({ label, tone }) => style.text(label, tone)).join(style.text(", ", "dim"))

    if (isNarrow) {
      line(style.bold(name))

      if (isWhole) {
        split(details.join(", "), width - GAP.length).forEach((part) => line(`${GAP}${style.text(part, "dim")}`))
        continue
      }

      const text = style.text(details.filter(Boolean).join(", "), "dim")
      const below = [end, details.some(Boolean) ? text : ""].filter(Boolean).join(GAP)

      if (below !== "") {
        line(`${GAP}${below}`)
      }
    } else {
      const cells = details.flatMap((detail, index) =>
        detailColumns[index] === 0 ? [] : [fit(detail, detailColumns[index] ?? 0)]
      )

      const start = `${style.bold(fit(name, Math.min(longest, room)))}${GAP}${style.text(cells.join(GAP), "dim")}`
      line(`${start}${end && `${GAP}${end}`}`.trimEnd())
    }
  }
}
