import { hostname } from "node:os"
import { setTimeout as sleep } from "node:timers/promises"
import { CommandError } from "@better-apps/refracto/commandError"
import {
  TERMINAL_PROBLEMS,
  type TerminalComputer,
  type TerminalStart
} from "@better-apps/refracto/review/terminalSignIn"
import { z } from "zod"
import { openExternally } from "../openExternally.ts"
import { findTextStream } from "../output.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { askDashboard, readAnswer, type DashboardQuestion } from "./askDashboard.ts"
import { showWaiting } from "./showWaiting.ts"

const STOP_TIMEOUT_MS = 2000

/** What a shell reports for a command that Ctrl+C stopped. */
const STOPPED_EXIT_CODE = 130

const SYSTEMS: Partial<Record<NodeJS.Platform, TerminalComputer["system"]>> = {
  darwin: "macos",
  linux: "linux",
  win32: "windows"
}

/** Written the way that a browser reads it, so it can't have signs that change the terminal. */
const urlSchema = z.url().transform((text) => new URL(text).href)

const startSchema = z.object({
  secret: z.string(),
  code: z.string().regex(/^[A-Z]{4}-[A-Z]{4}$/),
  page: urlSchema,
  link: urlSchema,
  secondsLeft: z.number(),
  pollSeconds: z.number()
}) satisfies z.ZodType<TerminalStart>

const problemSchema = z.object({ reason: z.enum(TERMINAL_PROBLEMS) })

/** What tests replace. */
export const BROWSER_PARTS = {
  openBrowser: openExternally,
  exit: (code: number): void => process.exit(code)
}

export interface BrowserQuestion {
  /** What the person sees above the code, such as `Sign in`. */
  title: string
  address: string
  opensBrowser: boolean
  ask: (path: string, question: DashboardQuestion) => Promise<Response>
  /** Gives the code. It gets the name of this computer, and `details`. */
  startPath: string
  details?: Readonly<Record<string, string>>
  /** Has the answer once someone said yes. */
  resultPath: string
  /** When someone says no. */
  canceled: CommandError
  /** Gets a new code. */
  command: string
}

/**
 * Shows a code, and waits until someone has said yes to it in the browser. The browser can be on another device. Returns what
 * the dashboard answers then.
 */
export async function waitForBrowser(question: BrowserQuestion, { openBrowser, exit } = BROWSER_PARTS) {
  const { title, address, ask } = question
  const start = await startCode(question)
  const stream = findTextStream()
  const opensBrowser = question.opensBrowser && hasBrowser()
  const screen = showWaiting({ ...start, title, isBrowserOpen: opensBrowser }, await readTerminal(stream), stream)

  if (opensBrowser) {
    openBrowser(start.link, () => screen.changeBrowser(false))
  }

  const handleStop = () => {
    screen.stop()
    // The page then says that nobody waits any more.
    void askDashboard(address, "/auth/terminal/stop", {
      method: "POST",
      body: { secret: start.secret },
      timeoutMs: STOP_TIMEOUT_MS
    })
      .catch(() => null)
      .finally(() => exit(STOPPED_EXIT_CODE))
  }

  process.once("SIGINT", handleStop)

  try {
    return await waitForAnswer(question, start, ask)
  } finally {
    process.off("SIGINT", handleStop)
    screen.stop()
  }
}

async function startCode({ address, ask, startPath, details }: BrowserQuestion): Promise<TerminalStart> {
  const response = await ask(startPath, {
    method: "POST",
    body: { ...details, computer: hostname() || "Unknown", system: SYSTEMS[process.platform] ?? null }
  })

  if (response.status === 401) {
    throw signedOut()
  }

  if (response.status === 429) {
    throw new CommandError("That was too many tries. Wait a minute, then try again.", { code: "tooManyTries" })
  }

  const start = await readAnswer(response, startSchema, address)

  if ([start.link, start.page].some((page) => new URL(page).origin !== address)) {
    throw new CommandError("The dashboard wants to open another website. Check the address.", {
      code: "dashboardNotAnswering"
    })
  }

  return start
}

/** Asks again and again, until someone has answered in the browser or the code has expired. */
async function waitForAnswer(
  { address, resultPath, canceled, command }: BrowserQuestion,
  { secret, secondsLeft, pollSeconds }: TerminalStart,
  ask: BrowserQuestion["ask"]
): Promise<Response> {
  const end = Date.now() + secondsLeft * 1000

  const expired = () =>
    new CommandError("The code has expired.", { code: "codeExpired", next: command, nextReason: "Get a new one" })

  while (Date.now() < end) {
    await sleep(pollSeconds * 1000)

    // The network can be away for a moment. The code still works after that.
    const response = await ask(resultPath, { method: "POST", body: { secret } }).catch(() => null)

    if (response?.status === 200) {
      return response
    }

    if (response?.status === 401) {
      throw signedOut()
    }

    if (response && response.status !== 202) {
      const { reason } = await readAnswer(response, problemSchema, address)

      throw reason === "declined" ? canceled : expired()
    }
  }

  throw expired()
}

const signedOut = () =>
  new CommandError("Your sign-in has ended.", {
    code: "signInNeeded",
    next: "refracto login",
    nextReason: "Sign in again"
  })

/** Someone who is connected from another computer sits in front of that one. */
function hasBrowser(): boolean {
  const { CI, DISPLAY, SSH_CONNECTION, WAYLAND_DISPLAY } = process.env

  if (CI || SSH_CONNECTION) {
    return false
  }

  return process.platform !== "linux" || Boolean(DISPLAY || WAYLAND_DISPLAY)
}
