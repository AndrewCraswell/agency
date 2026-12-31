import type { Terminal } from "../terminal/terminal.ts"
import { drawCounts, drawStories, type OpenStory, type StateCounts } from "./drawResult.ts"
import { createPage, type NextCommand } from "./page.ts"

/** Where a run comes from. */
export interface RunOrigin {
  title: string
  /** The branch and the author, as far as the title doesn't say them. */
  details: readonly string[]
  /** Such as "2 hours ago". */
  age: string
}

export interface StatusView {
  origin: RunOrigin
  counts: StateCounts
  stories: readonly OpenStory[]
  /** Lists every story that needs something, however many fit into the window. */
  showAll: boolean
  /** Sentences about the run as a whole. */
  notes: readonly string[]
  next: readonly NextCommand[]
  /** Lists every story, when they don't all fit. */
  listCommand: string
  part?: { first: boolean; last: boolean; total: number; widest: number }
}

/** Draws how a run stands. */
export function drawStatus(view: StatusView, terminal: Terminal): string {
  const { origin, counts, stories, showAll, notes, next, listCommand } = view
  const page = createPage(terminal)
  const { style } = page
  const hasLogo = style.hasColor && terminal.hasSymbols

  if (!view.part || view.part.first) {
    page.line()
    // A narrow window has no room for the age next to the title.
    const isNarrow = page.size === "narrow"
    const [branch, ...others] = origin.details
    const details = isNarrow ? [branch, [...others, origin.age].join(", ")] : [origin.details.join(", ")]
    page.heading(origin.title, isNarrow ? "" : origin.age)

    for (const text of details.filter(Boolean)) {
      page.line(`${hasLogo ? "    " : ""}${style.text(text!, "dim")}`)
    }

    page.line()
    drawCounts(page, counts)
    page.line()
  }

  const isCut = drawStories(page, stories, terminal, {
    showAll,
    total: view.part?.total,
    widest: showAll ? view.part?.widest : undefined
  })

  if (view.part && !view.part.last) {
    return page.lines.join("\n").trimEnd()
  }

  if (stories.length === 0) {
    page.line(`${style.text(style.symbols.done, "good")} ${style.bold("Nothing left to review")}`)
    page.line()
  }

  for (const note of notes) {
    page.sentence(note)
    page.line()
  }

  page.next([...next, ...(isCut ? [{ command: listCommand, reason: "List every story" }] : [])])

  return page.lines.join("\n").trimEnd()
}
