import { plural } from "@better-apps/refracto/plural"
import type { PictureSize } from "../terminal/drawPicture.ts"
import type { Pixels } from "../terminal/scalePicture.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { drawBar, drawCounts, drawState, type StateCounts, type StoryState } from "./drawResult.ts"
import { createPage, measure, type NextCommand, type Page } from "./page.ts"

const PICTURE: PictureSize = { columns: 10, rows: 3 }

/** From the start of one picture to the start of the next. */
const PICTURE_STEP = 12

/** The empty rows, the steps, and the bar, which a low window needs for itself. */
const ROWS_WITHOUT_STORIES = 9

const MOST_STORIES_WITHOUT_PICTURES = 8

/** The columns of a list without pictures. */
const STATE_COLUMNS = 11

const SECOND_MS = 1000
const SECONDS_IN_MINUTE = 60

/** Something that Refracto did or does during a run. */
export interface RunStep {
  text: string
  ms: number
}

export interface CapturedStory {
  id: string
  state: StoryState
  picture: Pixels | null
}

export interface ProgressView {
  done: readonly RunStep[]
  /** What happens now. */
  now: string
  /** Null as long as nobody knows how much there is to do. */
  captures: { done: number; total: number; msLeft: number | null } | null
  /** The ones to show below, in the order that they were captured. */
  stories: readonly CapturedStory[]
  /** Counts up, which turns the sign in front of the current step. */
  tick: number
}

export interface FinishedRunView {
  pictures: number
  stories: number
  ms: number
  counts: StateCounts
  notes: readonly string[]
  next: readonly NextCommand[]
}

/** Draws the title of a run. It stays above everything that follows. */
export function drawRunHeading({ project, branch }: { project: string; branch: string }, terminal: Terminal): string {
  const page = createPage(terminal)
  page.line()

  if (page.size === "narrow") {
    page.heading(project)
  } else {
    page.heading(project, branch)
  }

  page.line()

  return page.lines.join("\n")
}

/** Draws what happens during a run. Every line stands for itself, so that only those that changed are drawn again. */
export function drawProgress({ done, now, captures, stories, tick }: ProgressView, terminal: Terminal): string[] {
  const page = createPage(terminal, { isTemporary: true })
  const { style } = page

  for (const { text, ms } of done) {
    page.line(`${style.text(style.symbols.done, "good")} ${text}`, style.text(formatDuration(ms), "dim"))
  }

  const isNarrow = page.size === "narrow"

  page.line(
    `${style.text(style.spinner(tick), "new")} ${style.bold(now)}`,
    captures ? describeCaptures(page, captures, isNarrow) : ""
  )

  if (captures) {
    page.line()
    page.line(drawBar(page, page.width, captures.total === 0 ? 1 : captures.done / captures.total, "spectrum"))
  }

  if (stories.length > 0) {
    page.line()
    drawStrip(page, stories, terminal)
  }

  return [...page.lines]
}

/** How many of the captured stories fit below the progress. */
export function countStoriesInStrip(terminal: Terminal): number {
  const rows = terminal.rows - ROWS_WITHOUT_STORIES

  if (terminal.pictures === null) {
    return Math.max(0, Math.min(MOST_STORIES_WITHOUT_PICTURES, rows))
  }

  const { size } = createPage(terminal)
  const lines = Math.min(size === "narrow" ? 2 : 1, Math.floor(rows / (PICTURE.rows + 2)))

  return Math.max(0, lines) * countPerLine(terminal)
}

/** Draws the result of a run, in the place of its progress. */
export function drawFinishedRun(view: FinishedRunView, terminal: Terminal): string {
  const { pictures, stories, ms, counts, notes, next } = view
  const page = createPage(terminal)
  const { style } = page
  const hasNews = Object.keys(counts).some((state) => state !== "unchanged")
  const taken = plural(pictures, "picture")
  const time = formatDuration(ms)
  const done = style.text(style.symbols.done, "good")

  if (hasNews) {
    const title = `${taken} of ${plural(stories, "story", "stories")}`
    page.line(`${done} ${style.bold(title)}`, style.text(time, "dim"))
    page.line()
    drawCounts(page, counts)
  } else {
    page.line(`${done} ${style.bold("Nothing changed")}`, style.text(`${taken}, ${time}`, "dim"))

    if (style.hasColor) {
      page.line()
      page.line(drawBar(page, page.width, 1, "spectrum"))
    }
  }

  page.line()

  for (const note of notes) {
    page.sentence(note)
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}

function describeCaptures(
  { style }: Page,
  { done, total, msLeft }: NonNullable<ProgressView["captures"]>,
  isNarrow: boolean
): string {
  const left = msLeft === null || isNarrow ? "" : `, ${formatDuration(msLeft)} left`

  return `${style.bold(done.toLocaleString("en-US"))} ${style.text(`of ${total.toLocaleString("en-US")}${left}`, "dim")}`
}

function drawStrip(page: Page, stories: readonly CapturedStory[], terminal: Terminal): void {
  if (terminal.pictures === null) {
    for (const { id, state } of stories) {
      const name = drawState(page, state)
      page.line(`${name}${" ".repeat(Math.max(1, STATE_COLUMNS - measure(name)))}${id}`)
    }

    return
  }

  const perLine = countPerLine(terminal)

  for (let start = 0; start < stories.length; start += perLine) {
    const shown = stories.slice(start, start + perLine)
    page.pictures(shown.map(({ picture }, index) => ({ ...PICTURE, column: index * PICTURE_STEP, picture })))

    // An unchanged story is only there to look at.
    const names = shown.map(({ state }) => (state === "unchanged" ? "" : drawState(page, state)))
    page.line(
      names
        .map((name) => `${name}${" ".repeat(PICTURE_STEP - measure(name))}`)
        .join("")
        .trimEnd()
    )
  }
}

function countPerLine(terminal: Terminal): number {
  const { width } = createPage(terminal)

  return Math.max(1, Math.floor((width + PICTURE_STEP - PICTURE.columns) / PICTURE_STEP))
}

export function formatDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / SECOND_MS))
  const minutes = Math.floor(seconds / SECONDS_IN_MINUTE)

  return minutes === 0 ? `${seconds} s` : `${minutes} min ${seconds % SECONDS_IN_MINUTE} s`
}
