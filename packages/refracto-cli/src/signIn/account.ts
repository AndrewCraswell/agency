import { CommandError } from "@better-apps/refracto/commandError"
import { z } from "zod"
import { askDashboard, readAnswer } from "./askDashboard.ts"
import type { SavedSignIn } from "./savedSignIn.ts"

const accountSchema = z.object({ id: z.string(), name: z.string(), email: z.string() })

export type Account = z.infer<typeof accountSchema>

/** Asks the dashboard whose sign-in this is. Fails when it doesn't count any more. */
export async function readAccount({ address, token }: SavedSignIn, timeoutMs?: number): Promise<Account> {
  const response = await askDashboard(address, "/auth/account", { token, timeoutMs })

  if (response.status === 401) {
    throw new CommandError("Your sign-in has ended.", {
      code: "signInNeeded",
      next: "refracto login",
      nextReason: "Sign in again"
    })
  }

  return readAnswer(response, accountSchema, address)
}
