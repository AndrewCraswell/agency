import { CommandError } from "@better-apps/refracto/commandError"
import type { TerminalConnection } from "@better-apps/refracto/review/terminalSignIn"
import { z } from "zod"
import { findTextStream, print, printJson } from "../output.ts"
import { drawDone } from "../screens/drawAccount.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { firstLine } from "../viewRun.ts"
import { readAccount } from "./account.ts"
import { askAs } from "./askAs.ts"
import { readAnswer } from "./askDashboard.ts"
import { systemKeys } from "./keyStore.ts"
import { readSignIn, removeConnection, type SavedSignIn } from "./savedSignIn.ts"
import { BROWSER_PARTS, waitForBrowser } from "./waitForBrowser.ts"

/** The only service with accounts so far. */
const GITHUB = { host: "github.com", name: "GitHub" }

const connectionSchema = z.object({
  host: z.string(),
  service: z.string(),
  account: z.string()
}) satisfies z.ZodType<TerminalConnection>

export interface ConnectFlags {
  json?: boolean
  browser?: boolean
  /** Takes the permission back instead. */
  off?: boolean
}

/** What tests replace. */
const PARTS = { keys: systemKeys, ...BROWSER_PARTS }

/** Connects the person's own account at GitHub, so that their approvals are commits in their name. */
export async function connect({ json = false, browser = true, off = false }: ConnectFlags, parts = PARTS) {
  const signIn = await readSignIn(parts.keys)

  if (!signIn) {
    throw new CommandError("Sign in first. Then you can connect GitHub.", {
      code: "signInNeeded",
      next: "refracto login",
      nextReason: "Sign in with your browser"
    })
  }

  await (off ? disconnect(signIn, json, parts) : connectWithBrowser(signIn, { json, browser }, parts))
}

async function connectWithBrowser(
  signIn: SavedSignIn,
  { json, browser }: Required<Pick<ConnectFlags, "browser" | "json">>,
  { keys, ...parts }: typeof PARTS
): Promise<void> {
  const response = await waitForBrowser(
    {
      title: `Connect ${GITHUB.name}`,
      address: signIn.address,
      opensBrowser: browser,
      // It also saves the connection, as it does whenever the dashboard sends one.
      ask: (path, question) => askAs(signIn, path, question, keys),
      startPath: "/auth/terminal/connection",
      details: { host: GITHUB.host },
      resultPath: "/auth/terminal/connection/result",
      canceled: new CommandError(`${GITHUB.name} isn't connected, because someone canceled it in the browser.`, {
        code: "connectionCanceled",
        next: "refracto connect",
        nextReason: "Try again"
      }),
      command: "refracto connect"
    },
    parts
  )

  const { host, service, account } = await readAnswer(response, connectionSchema, signIn.address)

  print(
    drawDone(`${firstLine(service)} is connected as ${firstLine(account)}`, null, await readTerminal(findTextStream()))
  )

  if (json) {
    printJson({ host, service, account })
  }
}

/** Takes the permission back at the service, which also ends it for the browser and for other terminals. */
async function disconnect(signIn: SavedSignIn, json: boolean, { keys }: typeof PARTS): Promise<void> {
  const { connections } = await readAccount(signIn, { keys })
  const wasConnected = connections.some(({ host }) => host === GITHUB.host)

  if (wasConnected) {
    await askAs(signIn, `/auth/connections/${GITHUB.host}`, { method: "DELETE" }, keys)
  }

  await removeConnection(signIn.token, GITHUB.host, keys)

  print(
    drawDone(
      wasConnected ? `${GITHUB.name} is disconnected` : `${GITHUB.name} wasn't connected`,
      wasConnected ? "This also counts for your browser and your other terminals." : null,
      await readTerminal(findTextStream())
    )
  )

  if (json) {
    printJson({ host: GITHUB.host, wasConnected })
  }
}
