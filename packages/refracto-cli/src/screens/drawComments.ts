import { plural } from "@better-apps/refracto/plural"
import type { Terminal } from "../terminal/terminal.ts"
import type { RunOrigin } from "./drawStatus.ts"
import { createPage, wrapParts, type NextCommand, type Page } from "./page.ts"
import type { Tone } from "./style.ts"

export interface MessageOnScreen {
  /** What a command calls it, such as "2" for the start of a conversation and "2.1" for the first answer. */
  number: string
  author: string
  age: string
  isNew: boolean
  isEdited: boolean
  /** Null for a message that its author deleted. */
  lines: readonly string[] | null
  pictures: number
  reactions: readonly { emoji: string; count: number }[]
}

export interface CommentOnScreen {
  /** The story, or what else it is about. */
  about: string
  /** The mode and the part of the picture. */
  details: readonly string[]
  marks: readonly { label: string; tone: Tone }[]
  messages: readonly MessageOnScreen[]
}

export interface CommentsView {
  origin: RunOrigin
  /** What was saved, if something was. */
  done: string | null
  comments: readonly CommentOnScreen[]
  notes: readonly string[]
  next: readonly NextCommand[]
}

/** Draws what people say about a run. */
export function drawComments({ origin, done, comments, notes, next }: CommentsView, terminal: Terminal): string {
  const page = createPage(terminal)
  const { style } = page

  page.line()
  page.heading(origin.title, page.size === "narrow" ? "" : origin.age)
  page.line()

  if (done !== null) {
    page.line(`${style.text(style.symbols.done, "good")} ${style.bold(done)}`)
    page.line()
  }

  const numbers = comments.flatMap(({ messages }) => messages.map(({ number }) => number.length))
  const indent = Math.max(0, ...numbers) + 2

  for (const comment of comments) {
    drawComment(page, comment, indent)
    page.line()
  }

  for (const note of notes) {
    page.sentence(note)
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}

function drawComment(page: Page, { about, details, marks, messages }: CommentOnScreen, indent: number): void {
  const { style } = page
  const shown = marks.map(({ label, tone }) => style.text(label, tone)).join("  ")

  if (page.size === "narrow") {
    const names = page.split(about, page.width).map((part) => style.text(part, "new"))
    const place = [...names, ...details.map((detail) => style.text(detail, "dim"))]
    wrapParts(place, page.width, "  ").forEach((line) => page.line(line))
    marks.forEach(({ label, tone }) => page.line(style.text(label, tone)))
  } else {
    const place = [style.text(about, "new"), ...details.map((detail) => style.text(detail, "dim"))].join("  ")
    page.line(place, shown)
  }

  for (const message of messages) {
    drawMessage(page, message, indent)
  }
}

function drawMessage(page: Page, message: MessageOnScreen, indent: number): void {
  const { style, width } = page
  const { number, author, age, isNew, isEdited, lines, pictures, reactions } = message
  const space = " ".repeat(indent)
  const facts = [age, ...(isEdited ? ["edited"] : [])].join(", ")
  // Next to the name, because the rest can go below it.
  const mark = isNew ? `  ${style.text("New", "new")}` : ""
  const start = `${style.bold(number.padEnd(indent))}${style.bold(author)}${mark}`
  const hasRoom = page.split(`${start}  ${facts}`, width).length === 1

  page.line(hasRoom ? `${start}  ${style.text(facts, "dim")}` : start)

  if (!hasRoom) {
    page.line(`${space}${style.text(facts, "dim")}`)
  }

  if (lines === null) {
    page.line(`${space}${style.text("Deleted", "dim")}`)

    return
  }

  for (const line of lines.flatMap((text) => page.split(text, width - indent))) {
    page.line(line === "" ? "" : `${space}${line}`)
  }

  const extras = [
    ...(pictures > 0 ? [plural(pictures, "picture")] : []),
    ...reactions.map(({ emoji, count }) => `${emoji} ${count}`)
  ]

  if (extras.length > 0) {
    page.line(`${space}${style.text(extras.join("  "), "dim")}`)
  }
}
