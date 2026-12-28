import { CommandError } from "@better-apps/refracto/commandError"
import { findTextStream, print, printJson } from "../output.ts"
import { drawPerson } from "../screens/drawAccount.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { firstLine } from "../viewRun.ts"
import { readAccount } from "./account.ts"
import { nameDashboard } from "./askDashboard.ts"
import { systemKeys } from "./keyStore.ts"
import { readSignIn } from "./savedSignIn.ts"

/** What tests replace. */
const PARTS = { keys: systemKeys }

/** Says who is signed in, after asking the dashboard whether that still counts. */
export async function whoami({ json = false }: { json?: boolean }, { keys } = PARTS): Promise<void> {
  const signIn = await readSignIn(keys)

  if (!signIn) {
    throw new CommandError("You aren't signed in.", {
      code: "signInNeeded",
      next: "refracto login",
      nextReason: "Sign in with your browser"
    })
  }

  const { address, endsAt } = signIn
  const { id, name, email, connections } = await readAccount(signIn, { keys })

  if (json) {
    printJson({ address, id, name, email, endsAt, connections })

    return
  }

  print(
    drawPerson(
      {
        name: firstLine(name),
        email: firstLine(email),
        dashboard: nameDashboard(address),
        accounts: connections.map(
          ({ host, account, state }) => firstLine(`${account} at ${host}`) + (state === "expired" ? ", expired" : "")
        )
      },
      await readTerminal(findTextStream())
    )
  )
}
