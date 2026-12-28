import { Navigate } from "@tanstack/react-router"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import { TERMINAL_PAGE } from "../../../../review/terminalSignIn.ts"
import { NotWorking } from "../components/NotWorking.tsx"
import { ChooseWay } from "./components/ChooseWay.tsx"
import { ConfirmEmail } from "./components/ConfirmEmail.tsx"
import { EmailSignIn } from "./components/EmailSignIn.tsx"
import { findPage } from "./SignInPage.utils.ts"

/** The server leads people here with all of these, except for `by`. */
const PARAMS = {
  page: parseAsString.withDefault("/"),
  by: parseAsStringLiteral(["email"]),
  confirm: parseAsStringLiteral(["email"]),
  problem: parseAsStringLiteral(["interrupted", "unavailable"])
}

export function SignInPage() {
  const [{ by, confirm, problem, ...params }, setParams] = useQueryStates(PARAMS)
  const page = findPage(params.page, location.origin)
  const openEmail = () => setParams({ by: "email", confirm: null, problem: null }, { history: "push" })
  const startAgain = () => setParams({ by: null, confirm: null, problem: "interrupted" })

  // The server decides anew what this person may see, so the whole app has to load again.
  const openApp = () => location.assign(page)

  // That page has the same buttons, next to the code from the terminal.
  const start =
    new URL(page).pathname === TERMINAL_PAGE ? (
      <Navigate to={TERMINAL_PAGE} search={problem === "interrupted" ? { problem } : {}} replace />
    ) : (
      <ChooseWay page={page} wasInterrupted={confirm !== null || problem === "interrupted"} onEmail={openEmail} />
    )

  if (problem === "unavailable") {
    return <NotWorking onRetry={() => setParams({ problem: null })} />
  }

  if (confirm) {
    return (
      <ConfirmEmail
        onSignedIn={openApp}
        onBack={() => setParams({ confirm: null })}
        onTooLate={startAgain}
        start={start}
      />
    )
  }

  if (by === "email") {
    return <EmailSignIn page={page} onSignedIn={openApp} onBack={() => setParams({ by: null })} />
  }

  return start
}
