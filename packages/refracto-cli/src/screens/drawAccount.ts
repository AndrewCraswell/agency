import type { Terminal } from "../terminal/terminal.ts"
import { createPage } from "./page.ts"

interface Person {
  name: string
  email: string
}

/** Greets someone who has just signed in. `file` is set when the system has no safe place for the sign-in. */
export function drawWelcome({ name, email, file }: Person & { file: string | null }, terminal: Terminal): string {
  const [firstName = name] = name.split(" ")

  const notes =
    file === null
      ? []
      : ["This computer has no store for passwords. Your sign-in is in a file that only you can read:", file]

  return drawHeading(`Welcome, ${firstName}`, [email], terminal, notes)
}

interface SignedInPerson extends Person {
  dashboard: string
  /** Such as `alexkim at github.com`. */
  accounts: readonly string[]
}

export function drawPerson({ name, email, dashboard, accounts }: SignedInPerson, terminal: Terminal): string {
  return drawHeading(name, [email, dashboard, ...accounts], terminal)
}

/** Says that something worked. */
export function drawDone(title: string, note: string | null, terminal: Terminal): string {
  const page = createPage(terminal)
  const { style } = page

  if (terminal.isInteractive) {
    page.line()
  }

  page.line(`${style.text(style.symbols.done, "good")} ${style.bold(title)}`)

  if (note) {
    page.line()
    page.sentence(note)
  }

  return page.lines.join("\n")
}

function drawHeading(
  title: string,
  details: readonly string[],
  terminal: Terminal,
  notes: readonly string[] = []
): string {
  const page = createPage(terminal)
  const { style } = page
  const hasLogo = style.hasColor && terminal.hasSymbols

  if (terminal.isInteractive) {
    page.line()
  }

  page.heading(title)

  for (const detail of details) {
    page.line(`${hasLogo ? "    " : ""}${style.text(detail, "dim")}`)
  }

  if (notes.length > 0) {
    page.line()
  }

  notes.forEach(page.sentence)

  return page.lines.join("\n")
}
