import { CommandError, type ErrorDetails } from "@better-apps/refracto/commandError"
import { z } from "zod"
import { askAs } from "./askAs.ts"
import { readAnswer } from "./askDashboard.ts"
import type { KeyStore } from "./keyStore.ts"
import type { SavedSignIn } from "./savedSignIn.ts"

const accountSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  /** Their accounts where repositories are, such as at `github.com`. Someone has to connect an expired one again. */
  connections: z.array(z.object({ host: z.string(), account: z.string(), state: z.enum(["connected", "expired"]) }))
})

const problemSchema = z.object({ message: z.string(), code: z.string().optional() })

/** What the dashboard can say no with, and the command that helps. */
const REFUSALS = new Map<string, ErrorDetails>([
  ["cannotPush", { code: "cannotPush" }],
  [
    "connectionExpired",
    { code: "connectionExpired", next: "refracto connect", nextReason: "Connect your account again" }
  ],
  ["decisionRefused", { code: "decisionRefused" }],
  ["notStarted", { code: "notStarted" }],
  ["notConnected", { code: "notConnected", next: "refracto connect", nextReason: "Connect your account" }],
  ["runClosed", { code: "runClosed" }],
  ["runReplaced", { code: "runReplaced", next: "refracto runs", nextReason: "See the newest ones" }],
  ["settingsUnreadable", { code: "settingsUnreadable" }]
])

export type Account = z.infer<typeof accountSchema>

const signInEnded = () =>
  new CommandError("Your sign-in has ended.", {
    code: "signInNeeded",
    next: "refracto login",
    nextReason: "Sign in again"
  })

/** Asks the dashboard whose sign-in this is. Fails when it doesn't count any more. */
export async function readAccount(
  signIn: SavedSignIn,
  { timeoutMs, keys }: { timeoutMs?: number; keys?: KeyStore } = {}
): Promise<Account> {
  const response = await askAs(signIn, "/auth/account", { timeoutMs }, keys)

  await checkAccess(signIn, response)

  return readAnswer(response, accountSchema, signIn.address)
}

/** Fails unless the dashboard has answered the question. Someone can lose their access at any time, and it says why. */
export async function checkAccess({ address }: SavedSignIn, response: Response): Promise<void> {
  if (response.ok) {
    return
  }

  if (response.status === 401) {
    throw signInEnded()
  }

  const { message, code = "" } = await readAnswer(response, problemSchema, address)
  const refusal = REFUSALS.get(code) ?? { code: response.status === 403 ? "notAllowed" : "failed" }
  throw new CommandError(message, refusal)
}
