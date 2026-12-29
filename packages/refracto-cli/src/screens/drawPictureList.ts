import type { Terminal } from "../terminal/terminal.ts"
import type { RunOrigin } from "./drawStatus.ts"
import { createPage, measure, type NextCommand } from "./page.ts"

/** The heading, what follows the list, and the command line around it. */
const ROWS_AROUND = 12
const FEWEST_ROWS = 3

const KINDS = ["before", "after", "difference"] as const

export type PictureKind = (typeof KINDS)[number]

export interface PictureListView {
  origin: RunOrigin
  pictures: readonly {
    story: string
    mode: string
    /** Empty when the run has none of this story. */
    kinds: readonly PictureKind[]
  }[]
  /** How many there are, and where. */
  summary: string
  next: readonly NextCommand[]
}

/** Draws which pictures of a run are saved, and where. */
export function drawPictureList(view: PictureListView, terminal: Terminal): string {
  const { origin, pictures, summary, next } = view
  const page = createPage(terminal)
  const { style } = page
  const isNarrow = page.size === "narrow"

  page.line()
  page.heading(origin.title, isNarrow ? "" : origin.age)
  page.line()

  if (summary === "") {
    page.line(style.bold(pictures.length === 0 ? "No pictures changed" : "The pictures aren't there anymore"))
    page.line()
    page.next(next)

    return page.lines.join("\n").trimEnd()
  }

  const room = Math.max(FEWEST_ROWS, terminal.rows - ROWS_AROUND)
  const rows = isNarrow ? Math.floor(room / 2) : room
  const shown = terminal.isInteractive && pictures.length > rows ? pictures.slice(0, rows - 1) : pictures
  const longest = Math.max(...shown.map(({ story, mode }) => measure(`${story}  ${mode}`)))

  for (const { story, mode, kinds } of shown) {
    const name = `${style.bold(story)}  ${style.text(mode, "dim")}`

    // Each kind has its own column, so a missing one is easy to see.
    const columns = KINDS.map((kind) => (kinds.includes(kind) ? kind : " ".repeat(kind.length)))
      .join("  ")
      .trimEnd()

    if (isNarrow) {
      page.line(name)
      page.line(`  ${kinds.length === 0 ? "no picture" : kinds.join(", ")}`)
    } else {
      page.line(
        `${name}${" ".repeat(longest - measure(`${story}  ${mode}`) + 4)}${kinds.length === 0 ? "no picture" : columns}`
      )
    }
  }

  if (shown.length < pictures.length) {
    page.line(`${style.bold(String(pictures.length - shown.length))} ${style.text("more", "dim")}`)
  }

  page.line()
  page.sentence(`${style.text(style.symbols.done, "good")} ${summary}`)
  page.line()
  page.next(next)

  return page.lines.join("\n").trimEnd()
}
