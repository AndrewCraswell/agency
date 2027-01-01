import type { Terminal } from "../terminal/terminal.ts"
import { createPage, measure, wrap, wrapParts, type NextCommand, type Page } from "./page.ts"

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
  capture?: string
  parts: readonly SetupPart[]
  /** Something to change by hand. */
  note: string | null
  /** For when it is done. */
  next: readonly NextCommand[]
  /** Counts up, which turns the sign in front of what is being added. */
  tick: number
}

export interface ChoiceView {
  question: string
  choices: readonly string[]
  chosen: number
}

export const capturePlaces = {
  refracto: "Refracto’s worker farm (default)",
  github: "GitHub Actions runners",
  own: "Your own worker farm"
} as const

export const captureQuestion = {
  question: "Where should Refracto process screenshots?",
  choices: Object.values(capturePlaces)
}

const LABEL_COLUMNS = 12
const KEY_GAP = "  "

/** The lines around the list of Storybooks. */
const LINES_AROUND = 8
const FEWEST_CHOICES = 3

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

  if (view.capture) {
    page.line()
    page.sentence(view.capture)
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

/** Draws one step of setup. A long list scrolls. */
export function drawChoice({ question, choices, chosen }: ChoiceView, terminal: Terminal): string[] {
  const page = createPage(terminal)
  const { style } = page
  const room = Math.max(FEWEST_CHOICES, terminal.rows - LINES_AROUND)
  const first = Math.min(Math.max(0, chosen - Math.floor(room / 2)), Math.max(0, choices.length - room))
  const shown = choices.slice(first, first + room)

  page.line()
  page.heading(question, choices.length > room ? `${chosen + 1} of ${choices.length}` : "")
  page.line()

  for (const [index, choice] of shown.entries()) {
    const isChosen = first + index === chosen
    page.line(isChosen ? `${style.text(style.symbols.next, "next")} ${style.bold(choice)}` : `  ${choice}`)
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
  const shortcuts = keys.map(([name, label]) => `${page.style.key(name)} ${label}`)
  wrapParts(shortcuts, page.width, KEY_GAP).forEach((line) => page.line(line))
}
