import { hostname } from "node:os"
import { setTimeout as sleep } from "node:timers/promises"
import { CommandError } from "@better-apps/refracto/commandError"
import {
  TERMINAL_PROBLEMS,
  type TerminalComputer,
  type TerminalProblem,
  type TerminalStart,
  type TerminalToken
} from "@better-apps/refracto/review/terminalSignIn"
import { z } from "zod"
import { openExternally } from "../openExternally.ts"
import { findTextStream, print, printJson } from "../output.ts"
import { drawWelcome } from "../screens/drawAccount.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { firstLine } from "../viewRun.ts"
import { readAccount } from "./account.ts"
import { askDashboard, readAnswer } from "./askDashboard.ts"
import { systemKeys } from "./keyStore.ts"
import { readAddress } from "./readAddress.ts"
import { findSignInFile, readSignIn, saveSignIn, type SavedSignIn } from "./savedSignIn.ts"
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

const tokenSchema = z.object({ token: z.string(), endsAt: z.string() }) satisfies z.ZodType<TerminalToken>
const problemSchema = z.object({ reason: z.enum(TERMINAL_PROBLEMS) })

export interface LoginFlags {
  json?: boolean
  /** The dashboard, if it isn't the one that we host. */
  address?: string
  browser?: boolean
}

/** What tests replace. */
const PARTS = {
  keys: systemKeys,
  openBrowser: openExternally,
  exit: (code: number): void => process.exit(code)
}

/** Signs in with the browser. The browser can be on another device. */
export async function login({ json = false, browser = true, ...flags }: LoginFlags, parts = PARTS): Promise<void> {
  const { keys, openBrowser, exit } = parts
  const address = readAddress(flags.address)
  // Someone whose sign-in is locked can still get a new one.
  const before = await readSignIn(keys).catch(() => null)
  const start = await startSignIn(address)
  const stream = findTextStream()
  const terminal = await readTerminal(stream)
  const opensBrowser = browser && hasBrowser()
  const screen = showWaiting({ ...start, isBrowserOpen: opensBrowser }, terminal, stream)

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
  let signIn: SavedSignIn

  try {
    signIn = { address, ...(await waitForToken(address, start)) }
  } finally {
    process.off("SIGINT", handleStop)
    screen.stop()
  }

  const place = await saveSignIn(signIn, keys)

  if (before) {
    // Nobody can use the old one any more, so it shouldn't stay valid. If this fails, it ends by itself.
    await askDashboard(before.address, "/auth/terminal", { method: "DELETE", token: before.token }).catch(() => null)
  }

  const { id, name, email } = await readAccount(signIn)

  print(
    drawWelcome(
      { name: firstLine(name), email: firstLine(email), file: place === "file" ? findSignInFile() : null },
      terminal
    )
  )

  if (json) {
    printJson({ address, id, name, email, endsAt: signIn.endsAt, keptIn: place })
  }
}

async function startSignIn(address: string): Promise<TerminalStart> {
  const response = await askDashboard(address, "/auth/terminal", {
    method: "POST",
    body: { computer: hostname() || "Unknown", system: SYSTEMS[process.platform] ?? null }
  })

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
async function waitForToken(address: string, { secret, secondsLeft, pollSeconds }: TerminalStart) {
  const end = Date.now() + secondsLeft * 1000

  while (Date.now() < end) {
    await sleep(pollSeconds * 1000)

    // The network can be away for a moment. The code still works after that.
    const response = await askDashboard(address, "/auth/terminal/token", { method: "POST", body: { secret } }).catch(
      () => null
    )

    if (response?.status === 200) {
      return readAnswer(response, tokenSchema, address)
    }

    if (response && response.status !== 202) {
      const { reason } = await readAnswer(response, problemSchema, address)

      throw describeProblem(reason)
    }
  }

  throw describeProblem("expired")
}

function describeProblem(reason: TerminalProblem): CommandError {
  return reason === "declined"
    ? new CommandError("The sign-in was canceled in the browser.", {
        code: "signInCanceled",
        next: "refracto login",
        nextReason: "Try again"
      })
    : new CommandError("The code has expired.", {
        code: "codeExpired",
        next: "refracto login",
        nextReason: "Get a new one"
      })
}

/** Someone who is connected from another computer sits in front of that one. */
function hasBrowser(): boolean {
  const { CI, DISPLAY, SSH_CONNECTION, WAYLAND_DISPLAY } = process.env

  if (CI || SSH_CONNECTION) {
    return false
  }

  return process.platform !== "linux" || Boolean(DISPLAY || WAYLAND_DISPLAY)
}
