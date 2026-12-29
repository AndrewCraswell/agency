import { measure, wrapParts, type Page } from "./page.ts"
import type { Tone } from "./style.ts"

const GAP = "  "

export interface Mark {
  label: string
  tone: Tone
}

/** Draws marks with details beside them. The details go below when both don't fit, and each stays in one piece if it can. */
export function drawDetails(
  { line, split, style, width }: Pick<Page, "line" | "split" | "style" | "width">,
  indent: string,
  marks: readonly Mark[],
  details: readonly string[]
): void {
  const room = width - indent.length
  const comma = style.text(", ", "dim")
  const shownMarks = marks.map(({ label, tone }) => style.text(label, tone))
  const texts = details.filter(Boolean)

  const together = [shownMarks.join(comma), texts.length > 0 ? style.text(texts.join(", "), "dim") : ""]
    .filter(Boolean)
    .join(GAP)

  if (together === "") {
    return
  }

  // A file or another program gets everything on one line.
  if (split(together, room).length === 1) {
    line(`${indent}${together}`)

    return
  }

  for (const part of wrapParts(shownMarks, room, comma)) {
    line(`${indent}${part}`)
  }

  for (const part of wrapParts(texts, room, ", ").flatMap((text) => split(text, room))) {
    line(`${indent}${style.text(part, "dim")}`)
  }
}

/** Fills a text up to the width of its column. */
export function pad(text: string, columns: number): string {
  return text + " ".repeat(Math.max(0, columns - measure(text)))
}
