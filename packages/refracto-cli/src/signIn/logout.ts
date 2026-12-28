import { CommandError } from "@better-apps/refracto/commandError"
import { findTextStream, print, printJson } from "../output.ts"
import { drawDone } from "../screens/drawAccount.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { askDashboard } from "./askDashboard.ts"
import { systemKeys } from "./keyStore.ts"
import { forgetSignIn, readSignIn } from "./savedSignIn.ts"

export interface LogoutFlags {
  json?: boolean
  /** Also signs out the terminals of this person on other computers. */
  everywhere?: boolean
}

/** What tests replace. */
const PARTS = { keys: systemKeys }

export async function logout({ json = false, everywhere = false }: LogoutFlags, { keys } = PARTS): Promise<void> {
  // A sign-in that stays locked can still be thrown away, but not taken back everywhere.
  const signIn = await readSignIn(keys).catch((error: Error) => {
    if (everywhere) {
      throw error
    }

    return null
  })

  if (everywhere) {
    await signOutEverywhere(signIn)
  }

  await forgetSignIn(keys)

  // This computer has forgotten the token. If nobody answers now, it ends by itself.
  const isTakenBack =
    everywhere ||
    !signIn ||
    (await askDashboard(signIn.address, "/auth/terminal", { method: "DELETE", token: signIn.token }).then(
      ({ ok }) => ok,
      () => false
    ))

  print(
    drawDone(
      describeResult({ wasSignedIn: signIn !== null, everywhere }),
      isTakenBack
        ? null
        : "The dashboard didn't answer, so it doesn't know yet. This computer has forgotten your sign-in.",
      await readTerminal(findTextStream())
    )
  )

  if (json) {
    printJson({ wasSignedIn: signIn !== null, everywhere, takenBack: isTakenBack })
  }
}

async function signOutEverywhere(signIn: Awaited<ReturnType<typeof readSignIn>>): Promise<void> {
  const response =
    signIn && (await askDashboard(signIn.address, "/auth/terminals", { method: "DELETE", token: signIn.token }))

  if (!response?.ok) {
    throw new CommandError("Sign in first. Then you can sign out every terminal.", {
      code: "signInNeeded",
      next: "refracto login"
    })
  }
}

function describeResult({ wasSignedIn, everywhere }: { wasSignedIn: boolean; everywhere: boolean }): string {
  if (everywhere) {
    return "Every terminal is signed out"
  }

  return wasSignedIn ? "You're signed out" : "You weren't signed in"
}
