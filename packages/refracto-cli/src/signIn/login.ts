import { CommandError } from "@better-apps/refracto/commandError"
import type { TerminalToken } from "@better-apps/refracto/review/terminalSignIn"
import { z } from "zod"
import { findTextStream, print, printJson } from "../output.ts"
import { drawWelcome } from "../screens/drawAccount.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { firstLine } from "../viewRun.ts"
import { readAccount } from "./account.ts"
import { askDashboard, readAnswer } from "./askDashboard.ts"
import { systemKeys } from "./keyStore.ts"
import { readAddress } from "./readAddress.ts"
import { findSignInFile, readSignIn, saveSignIn, type SavedSignIn } from "./savedSignIn.ts"
import { BROWSER_PARTS, waitForBrowser } from "./waitForBrowser.ts"

const tokenSchema = z.object({ token: z.string(), endsAt: z.string() }) satisfies z.ZodType<TerminalToken>

export interface LoginFlags {
  json?: boolean
  /** The dashboard, if it isn't the one that we host. */
  address?: string
  browser?: boolean
}

/** What tests replace. */
const PARTS = { keys: systemKeys, ...BROWSER_PARTS }

/** Signs in with the browser. The browser can be on another device. */
export async function login({ json = false, browser = true, ...flags }: LoginFlags, parts = PARTS): Promise<void> {
  const { keys } = parts
  const address = readAddress(flags.address)
  // Someone whose sign-in is locked can still get a new one.
  const before = await readSignIn(keys).catch(() => null)

  const response = await waitForBrowser(
    {
      title: "Sign in",
      address,
      opensBrowser: browser,
      ask: (path, question) => askDashboard(address, path, question),
      startPath: "/auth/terminal",
      resultPath: "/auth/terminal/token",
      canceled: new CommandError("The sign-in was canceled in the browser.", {
        code: "signInCanceled",
        next: "refracto login",
        nextReason: "Try again"
      }),
      command: "refracto login"
    },
    parts
  )

  const signIn: SavedSignIn = { address, ...(await readAnswer(response, tokenSchema, address)) }
  const place = await saveSignIn(signIn, keys)

  if (before) {
    // Nobody can use the old one any more, so it shouldn't stay valid. If this fails, it ends by itself.
    await askDashboard(before.address, "/auth/terminal", { method: "DELETE", token: before.token }).catch(() => null)
  }

  const { id, name, email } = await readAccount(signIn, { keys })

  print(
    drawWelcome(
      { name: firstLine(name), email: firstLine(email), file: place === "file" ? findSignInFile() : null },
      await readTerminal(findTextStream())
    )
  )

  if (json) {
    printJson({ address, id, name, email, endsAt: signIn.endsAt, keptIn: place })
  }
}
