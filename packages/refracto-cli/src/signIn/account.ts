import { CommandError } from "@better-apps/refracto/commandError"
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

export type Account = z.infer<typeof accountSchema>

/** Asks the dashboard whose sign-in this is. Fails when it doesn't count any more. */
export async function readAccount(
  signIn: SavedSignIn,
  { timeoutMs, keys }: { timeoutMs?: number; keys?: KeyStore } = {}
): Promise<Account> {
  const response = await askAs(signIn, "/auth/account", { timeoutMs }, keys)

  if (response.status === 401) {
    throw new CommandError("Your sign-in has ended.", {
      code: "signInNeeded",
      next: "refracto login",
      nextReason: "Sign in again"
    })
  }

  return readAnswer(response, accountSchema, signIn.address)
}
