import type { Terminal } from "../terminal/terminal.ts"
import { drawCode } from "./drawCode.ts"
import { drawBar } from "./drawResult.ts"
import { createPage } from "./page.ts"

/** What the large letters need, with the space in front of them. */
const LARGE_CODE_COLUMNS = 63
const LARGE_CODE_ROWS = 18

const INDENT = "    "

export interface SignInView {
  /** What saying yes does, such as `Sign in` or `Connect GitHub`. */
  title: string
  /** Such as `WDJB-MJHT`. */
  code: string
  /** Where people type the code. */
  page: string
  /** The same page with the code in it. */
  link: string
  /** The browser of this computer shows the page. */
  isBrowserOpen: boolean
  secondsLeft: number
  /** How long the code works in all. */
  lifeSeconds: number
  /** Counts up, which turns the sign in front of the last step. */
  tick: number
}

/** Draws what someone sees while the command waits for the browser. */
export function drawSignIn(view: SignInView, terminal: Terminal): string[] {
  const { code, link, isBrowserOpen, secondsLeft, lifeSeconds, tick } = view

  if (!terminal.isInteractive) {
    return [`Open ${link}`, `Only continue there if it shows this code: ${code}`]
  }

  const page = createPage(terminal)
  const { style } = page
  const address = style.text(view.page.replace("https://", ""), "new")

  page.line()
  page.heading(view.title)
  page.line()
  page.sentence(
    isBrowserOpen
      ? "Your browser is open. Check that it shows this code:"
      : `Go to ${address} on any device and type this code:`
  )
  page.line()

  const hasRoom = page.width >= LARGE_CODE_COLUMNS && terminal.rows >= LARGE_CODE_ROWS

  for (const line of terminal.hasSymbols && hasRoom ? drawCode(code) : [code]) {
    page.line(`${INDENT}${style.bold(line)}`)
  }

  page.line()
  page.line(
    `${style.text(style.spinner(tick), "new")} Waiting for the browser`,
    style.text(`${formatTime(secondsLeft)} left`, "dim")
  )
  page.line(drawBar(page, page.width, secondsLeft / lifeSeconds, "spectrum", { isThin: true }))

  if (isBrowserOpen) {
    page.line()
    page.sentence(
      `${style.text("No browser here? Go to", "dim")} ${address} ${style.text("on any device and type the code.", "dim")}`
    )
  }

  return [...page.lines]
}

/** Such as `4:41`. */
function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}
