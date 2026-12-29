import type { Terminal } from "../terminal/terminal.ts"
import { createPage, wrapParts, type NextCommand, type Page } from "./page.ts"

export interface NotificationOnScreen {
  /** What a command calls it, such as "3f2a1c". */
  name: string
  /** Such as "Kat Larsson mentioned you". */
  event: string
  age: string
  isNew: boolean
  /** What they said, or the title of the run. Null for something that its author deleted. */
  text: string | null
  /** What it is about, and the project. */
  details: readonly string[]
}

export interface NotificationsView {
  /** How many are new, with those that aren't in the list. */
  unread: number
  /** The newest first. */
  notifications: readonly NotificationOnScreen[]
  next: readonly NextCommand[]
}

/** Draws what reached someone. */
export function drawNotifications({ unread, notifications, next }: NotificationsView, terminal: Terminal): string {
  const page = createPage(terminal)
  const indent = Math.max(0, ...notifications.map(({ name }) => name.length)) + 2

  page.line()
  page.heading("Notifications", unread > 0 ? `${unread} new` : "")
  page.line()

  if (notifications.length === 0) {
    page.sentence("You're all caught up.")
    page.line()
  }

  for (const notification of notifications) {
    drawNotification(page, notification, indent)
    page.line()
  }

  page.next(next)

  return page.lines.join("\n").trimEnd()
}

function drawNotification(page: Page, notification: NotificationOnScreen, indent: number): void {
  const { size, split, style, width } = page
  const { name, event, age, isNew, text, details } = notification
  const isNarrow = size === "narrow"
  const space = " ".repeat(isNarrow ? 2 : indent)
  const room = width - space.length
  const mark = isNew ? style.text("New", "new") : ""
  const say = isNew ? style.bold : (words: string) => words

  if (isNarrow) {
    page.line(style.text(name, "dim"), mark)
    split(event, room).forEach((part) => page.line(`${space}${say(part)}`))
  } else {
    page.line(`${style.text(name.padEnd(indent), "dim")}${say(event)}${mark && `  ${mark}`}`, style.text(age, "dim"))
  }

  const lines = text === null ? [style.text("Deleted", "dim")] : split(text, room)
  lines.forEach((line) => page.line(`${space}${line}`))

  const facts = [...(isNarrow ? [age] : []), ...details]
  // A name that needs several lines has them to itself. Nothing is cut.
  const areShort = facts.every((fact) => split(fact, room).length === 1)
  const rows = areShort ? wrapParts(facts, room, "  ") : facts.flatMap((fact) => split(fact, room))
  rows.forEach((row) => page.line(`${space}${style.text(row, "dim")}`))
}
