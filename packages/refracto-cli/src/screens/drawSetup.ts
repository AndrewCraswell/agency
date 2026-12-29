import type { Terminal } from "../terminal/terminal.ts"
import { createPage, measure, wrap, type NextCommand, type Page } from "./page.ts"

export interface SetupPart {
  /** Such as "Packages". */
  label: string
  values: readonly string[]
  /** `there` is for what the repository had before. */
  state: "planned" | "adding" | "added" | "there"
}

export interface SetupView {
  /** The project's folder, or the name of the repository. */
  name: string
  step: "ask" | "adding" | "done"
  parts: readonly SetupPart[]
  /** Something to change by hand. */
  note: string | null
  /** For when it is done. */
  next: readonly NextCommand[]
  /** Counts up, which turns the sign in front of what is being added. */
  tick: number
}

export interface StorybooksView {
  folders: readonly string[]
  chosen: number
}

const LABEL_COLUMNS = 12
const KEY_GAP = "  "

/** The lines around the list of Storybooks. */
const LINES_AROUND = 8
const FEWEST_FOLDERS = 3

/** Draws what gets added, before, during, and after it. */
export function drawSetup(view: SetupView, terminal: Terminal): string[] {
  const { name, next, note, parts, step } = view
  const page = createPage(terminal)
  const { style } = page
  const isNew = parts.some(({ state }) => state !== "there")

  const titles = {
    ask: `Add Refracto to ${name}?`,
    adding: `Adding Refracto to ${name}`,
    done: `Refracto is in ${name}`
  }

  page.line()
  page.heading(step === "done" && !isNew ? `${name} already has Refracto` : titles[step])
  page.line()

  for (const part of parts) {
    drawPart(page, part, view.tick, isNew ? "Already there" : "")
  }

  if (note) {
    page.line()
    page.sentence(style.text(note, "changed"))
  }

  if (step === "ask") {
    page.line()
    drawKeys(page, [
      ["Enter", "Add"],
      ["Esc", "Cancel"]
    ])
  }

  if (step === "done") {
    page.line()
    page.next(next)
  }

  return [...page.lines]
}

function drawPart(page: Page, { label, state, values }: SetupPart, tick: number, thereNote: string): void {
  const { style, size, width } = page

  const marks = {
    planned: style.text("+", "new"),
    adding: style.text(style.spinner(tick), "new"),
    added: style.text(style.symbols.done, "good"),
    there: style.text(style.symbols.done, "dim")
  }

  const right = state === "there" && thereNote ? style.text(thereNote, "dim") : ""
  const isNarrow = size === "narrow"
  const indent = " ".repeat(isNarrow ? 2 : LABEL_COLUMNS)
  const title = `${marks[state]} ${style.bold(label)}`
  const lines = joinValues(values, width - indent.length - (isNarrow ? 0 : measure(right) + 1))

  if (isNarrow) {
    page.line(title, right)
    lines.forEach((text) => page.line(`${indent}${text}`))
  } else {
    page.line(`${title}${" ".repeat(LABEL_COLUMNS - measure(title))}${lines[0]}`, right)
    lines.slice(1).forEach((text) => page.line(`${indent}${text}`))
  }
}

const joinValues = (values: readonly string[], width: number) => wrap(values.join(", "), width)

/** Draws the question which Storybook someone means. A long list scrolls. */
export function drawStorybooks({ folders, chosen }: StorybooksView, terminal: Terminal): string[] {
  const page = createPage(terminal)
  const { style } = page
  const room = Math.max(FEWEST_FOLDERS, terminal.rows - LINES_AROUND)
  const first = Math.min(Math.max(0, chosen - Math.floor(room / 2)), Math.max(0, folders.length - room))
  const shown = folders.slice(first, first + room)

  page.line()
  page.heading("Which Storybook?", folders.length > room ? `${chosen + 1} of ${folders.length}` : "")
  page.line()

  for (const [index, folder] of shown.entries()) {
    const isChosen = first + index === chosen
    page.line(isChosen ? `${style.text(style.symbols.next, "next")} ${style.bold(folder)}` : `  ${folder}`)
  }

  page.line()
  drawKeys(page, [
    [`${style.symbols.up} ${style.symbols.down}`, "Move"],
    ["Enter", "Choose"],
    ["Esc", "Cancel"]
  ])

  return [...page.lines]
}

/** Draws which keys there are, and what they do. */
export function drawKeys(page: Page, keys: readonly (readonly [name: string, label: string])[]): void {
  page.line(keys.map(([name, label]) => `${page.style.key(name)} ${label}`).join(KEY_GAP))
}
