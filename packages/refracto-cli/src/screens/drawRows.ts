import { drawDetails, pad, type Mark } from "./drawDetails.ts"
import { measure, type Page } from "./page.ts"

const GAP = "  "

/** With less room, a name says nothing, so its details go below it. */
const FEWEST_NAME_COLUMNS = 24

/** Something in a list. */
export interface Row {
  name: string
  /** Every row has the same ones. An empty one leaves its place free. */
  details: readonly string[]
  /** What someone should know about it, such as that it waits for a review. */
  marks?: readonly Mark[]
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

/** Draws each row on a line, or its details below its name where there is too little room. */
export function drawRows(page: Page, rows: readonly Row[], columns: RowColumns): void {
  const { line, size, split, style, width } = page
  const [longest = 0, ...detailColumns] = columns
  const marksOf = ({ marks = [] }: Row) => marks.map(({ label }) => label).join(", ")
  const taken = [...detailColumns.filter((room) => room > 0), Math.max(0, ...rows.map((row) => measure(marksOf(row))))]
  const room = width - taken.reduce((sum, column) => sum + (column > 0 ? column + GAP.length : 0), 0)
  const isNarrow = size === "narrow" || room < Math.min(longest, FEWEST_NAME_COLUMNS)

  for (const row of rows) {
    const { name, details, marks = [], isWhole = false } = row

    if (isNarrow) {
      split(name, width).forEach((part) => line(style.bold(part)))

      if (isWhole) {
        split(details.join(", "), width - GAP.length).forEach((part) => line(`${GAP}${style.text(part, "dim")}`))
      } else {
        drawDetails(page, GAP, marks, details)
      }
    } else {
      const end = marks.map(({ label, tone }) => style.text(label, tone)).join(style.text(", ", "dim"))

      const cells = details.flatMap((detail, index) =>
        detailColumns[index] === 0 ? [] : [pad(detail, detailColumns[index] ?? 0)]
      )

      const nameColumns = Math.min(longest, room)
      const [first = "", ...others] = split(name, nameColumns)
      const start = `${style.bold(pad(first, nameColumns))}${GAP}${style.text(cells.join(GAP), "dim")}`
      line(`${start}${end && `${GAP}${end}`}`.trimEnd())
      others.forEach((part) => line(style.bold(part)))
    }
  }
}
