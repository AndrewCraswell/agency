import { plural } from "@better-apps/refracto/plural"
import type { Pixels } from "../terminal/scalePicture.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { measure, type Page } from "./page.ts"
import type { Tone } from "./style.ts"

/** How a story stands, the most urgent state first. */
export type StoryState =
  | "failed"
  | "accessibility"
  | "changed"
  | "new"
  | "removed"
  | "rejected"
  | "approved"
  | "flaky"
  | "failingOnMain"
  | "unchanged"

interface StateLook {
  label: string
  /** For places without room for the label. */
  shortLabel?: string
  /** Follows the number of stories. */
  count: string
  tone: Tone
}

export const STATES: Readonly<Record<StoryState, StateLook>> = {
  failed: { label: "Failed", count: "failed", tone: "failed" },
  accessibility: { label: "Accessibility", shortLabel: "Issues", count: "with issues", tone: "issues" },
  changed: { label: "Changed", count: "changed", tone: "changed" },
  new: { label: "New", count: "new", tone: "new" },
  removed: { label: "Removed", count: "removed", tone: "next" },
  rejected: { label: "Rejected", count: "rejected", tone: "failed" },
  approved: { label: "Approved", count: "approved", tone: "good" },
  flaky: { label: "Flaky", count: "flaky", tone: "dim" },
  failingOnMain: { label: "Fails on main", count: "already failing on main", tone: "dim" },
  unchanged: { label: "Unchanged", count: "unchanged", tone: "off" }
}

/** The order in which people see them. */
export const STATE_ORDER: readonly StoryState[] = [
  "failed",
  "accessibility",
  "changed",
  "new",
  "removed",
  "rejected",
  "approved",
  "flaky",
  "failingOnMain",
  "unchanged"
]

export type StateCounts = Readonly<Partial<Record<StoryState, number>>>

/** A story that someone has to look at. */
export interface OpenStory {
  id: string
  states: readonly StoryState[]
  /** Why it failed, or which issues it has. */
  problem: string | null
  modes: readonly string[]
  /** How much of the picture differs, from 0 to 1, in the mode where it changed the most. */
  share: number | null
  picture: Pixels | null
}

/** The width of a single story in the bar, so that one failure among hundreds of stories is still there to see. */
const SMALLEST_SHARE = 0.08

/** How much of the bar stays for the stories that nobody has to look at. */
const SETTLED_SHARE = 0.12

const LEGEND_GAP = { narrow: 2, normal: 3, wide: 4 }

/** The columns of a list without pictures. */
const LABEL_COLUMNS = 18

/** How far a difference fills its bar. Most are small, so a tenth of the picture fills it. */
export const FULL_DIFFERENCE = 0.1

const DIFFERENCE_COLUMNS = 30

/** What else has to fit: how many more there are, two commands to go on with, and the command line before and after. */
const ROWS_BELOW = 6

const FEWEST_STORIES = 3

/** Shows how many stories have each state: as a bar and a legend, or as a sentence when colors can't show it. */
export function drawCounts(page: Page, counts: StateCounts): void {
  const { style, width, size } = page

  const found = STATE_ORDER.flatMap((state) => {
    const count = counts[state] ?? 0

    return count > 0 ? [{ ...STATES[state], state, count, words: STATES[state].count }] : []
  })

  const words = found.map(({ count, words: text }) => `${style.bold(count.toLocaleString("en-US"))} ${text}`)

  if (!style.hasColor || style.symbols.dot === "") {
    page.sentence(words.join(", "))

    return
  }

  const widths = shareBar(
    found.map(({ state, count }) => ({ count, isSettled: state === "unchanged" })),
    width
  )

  page.line(found.map(({ tone }, index) => style.area(style.symbols.area.repeat(widths[index]!), tone)).join(" "))
  page.line()

  const gap = " ".repeat(LEGEND_GAP[size])
  let line = ""

  for (const [index, { tone }] of found.entries()) {
    const entry = `${style.area(style.symbols.dot, tone)} ${words[index]}`

    if (line !== "" && measure(line) + gap.length + measure(entry) > width) {
      page.line(line)
      line = entry
    } else {
      line = line === "" ? entry : `${line}${gap}${entry}`
    }
  }

  page.line(line)
}

/**
 * Shares the columns of a bar. The width grows more slowly than the number, or one failure among hundreds of stories would
 * be too small to see. The words below have the exact numbers.
 */
function shareBar(parts: readonly { count: number; isSettled: boolean }[], width: number): number[] {
  const room = width - parts.length + 1
  const weigh = (count: number) => SMALLEST_SHARE * (1 + Math.log2(count) / 2)
  const open = parts.filter(({ isSettled }) => !isSettled)
  const wanted = open.reduce((sum, { count }) => sum + weigh(count), 0)
  const hasSettled = open.length < parts.length
  const most = hasSettled ? 1 - SETTLED_SHARE : 1
  const scale = wanted > most || !hasSettled ? most / wanted : 1

  const widths = parts.map(({ count, isSettled }) =>
    isSettled ? 0 : Math.max(1, Math.floor(weigh(count) * scale * room))
  )

  // The last part ends the bar at the margin.
  const last = widths.length - 1

  return widths.map((columns, index) =>
    index === last ? Math.max(1, room - widths.slice(0, last).reduce((sum, part) => sum + part, 0)) : columns
  )
}

/** Names a state where there is only room for one word. */
export function drawState({ style }: Page, state: StoryState): string {
  const { label, shortLabel = label, tone } = STATES[state]

  return style.text(shortLabel, tone)
}

/** Draws a bar that is filled up to a share, from 0 to 1. */
export function drawBar(
  { style }: Page,
  columns: number,
  share: number,
  tone: Tone | "spectrum",
  { isThin = tone !== "spectrum" } = {}
): string {
  const filled = Math.min(columns, Math.max(share > 0 ? 1 : 0, Math.round(columns * share)))
  const character = isThin ? style.symbols.line : style.symbols.area

  if (character === "#") {
    return `[${"#".repeat(Math.round((filled * (columns - 2)) / columns))}`.padEnd(columns - 1, ".") + "]"
  }

  const bar =
    tone === "spectrum"
      ? Array.from({ length: filled }, (_column, index) => style.spectrum(character, index / columns)).join("")
      : style.area(character.repeat(filled), tone)

  const rest = style.hasColor ? character : style.symbols.rule

  return `${bar}${style.area(rest.repeat(columns - filled), "off")}`
}

/** Lists the stories to look at, as many as fit into the window. Returns whether it left some out. */
export function drawStories(
  page: Page,
  stories: readonly OpenStory[],
  { rows, pictures }: Terminal,
  {
    showAll = false,
    total = stories.length,
    widest
  }: { showAll?: boolean; total?: number | undefined; widest?: number | undefined } = {}
): boolean {
  const { style } = page
  const isTall = page.size === "wide" && pictures !== null
  const fitting = Math.max(FEWEST_STORIES, Math.floor((rows - page.height - ROWS_BELOW) / countRows(page, pictures)))
  const shown = showAll ? stories : stories.slice(0, fitting)

  const idWidth = widest ?? shown.reduce((width, story) => Math.max(width, story.id.length), 0)

  for (const story of shown) {
    if (pictures !== null) {
      drawWithPicture(page, story, isTall)
      page.line()
    } else if (page.size === "narrow") {
      page.line(style.bold(story.id), drawTags(page, story))
      page.line(style.text(describeShortly(story), "dim"))
      page.line()
    } else {
      drawInColumns(page, story, idWidth)
    }
  }

  if (pictures === null && page.size !== "narrow" && shown.length > 0) {
    page.line()
  }

  const more = showAll ? 0 : total - shown.length

  if (more > 0) {
    page.line(`${style.bold(more.toLocaleString("en-US"))} ${style.text("more", "dim")}`)
    page.line()
  }

  return more > 0
}

/** How many rows a story takes, with the empty one below it. */
function countRows({ size }: Page, pictures: Terminal["pictures"]): number {
  if (pictures === null) {
    return size === "narrow" ? 3 : 1
  }

  return size === "wide" ? 4 : 3
}

function drawWithPicture(page: Page, story: OpenStory, isTall: boolean): void {
  const { style } = page
  const { id, modes, problem, share, picture } = story
  const title = { left: style.bold(id), right: drawTags(page, story) }
  const size = isTall ? { columns: 10, rows: 3 } : { columns: 6, rows: 2 }

  const texts = isTall
    ? [
        title,
        { left: style.text(problem ?? modes.join(", "), "dim") },
        ...(share === null
          ? []
          : [
              {
                left: `${drawBar(page, DIFFERENCE_COLUMNS, share / FULL_DIFFERENCE, "changed")}  ${style.text(describeShare(story), "dim")}`
              }
            ])
      ]
    : [title, { left: style.text(describeShortly(story), "dim") }]

  page.pictures([{ column: 0, picture, ...size }], texts)
}

function drawInColumns(page: Page, story: OpenStory, idColumns: number): void {
  const { style } = page
  const label = drawTags(page, story)
  const space = (text: string, columns: number) => " ".repeat(Math.max(1, columns - measure(text)))

  page.line(
    `${label}${space(label, LABEL_COLUMNS)}${style.bold(story.id)}${space(story.id, idColumns + 3)}${style.text(describeShortly(story), "dim")}`
  )
}

function drawTags({ style, size }: Pick<Page, "size" | "style">, { states }: OpenStory): string {
  return states
    .map((state) => {
      const { label, shortLabel = label, tone } = STATES[state]

      return style.tag(size === "narrow" ? shortLabel : label, tone)
    })
    .join(style.hasColor ? " " : ", ")
}

function describeShortly({ problem, ...story }: OpenStory): string {
  const { modes, share } = story
  const where = modes.length === 1 ? modes[0]! : plural(modes.length, "mode")

  return problem ?? (share === null ? where : `${where}, ${describeShare(story)}`)
}

function describeShare({ modes, share }: Pick<OpenStory, "modes" | "share">): string {
  const percent = formatPercent(share ?? 0)

  return modes.length === 1 ? percent : `up to ${percent}`
}

/** A tiny difference never becomes 0%. */
export function formatPercent(share: number): string {
  const percent = share * 100

  return percent > 0 && percent < 0.1 ? "less than 0.1%" : `${Number(percent.toFixed(1))}%`
}
