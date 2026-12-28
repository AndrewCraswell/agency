import { Navigate } from "@tanstack/react-router"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import { TERMINAL_PAGE } from "../../../../review/terminalSignIn.ts"
import { connectOfferUrl, GITHUB } from "../../../shared/api/signInApi.ts"
import { NotWorking } from "../components/NotWorking.tsx"
import { ChooseWay } from "./components/ChooseWay.tsx"
import { ConfirmEmail } from "./components/ConfirmEmail.tsx"
import { ConnectGitHub } from "./components/ConnectGitHub.tsx"
import { EmailSignIn } from "./components/EmailSignIn.tsx"
import { findPage } from "./SignInPage.utils.ts"

/** The server leads people here with all of these, except for `by`. */
const PARAMS = {
  page: parseAsString.withDefault("/"),
  by: parseAsStringLiteral(["email"]),
  confirm: parseAsStringLiteral(["email"]),
  /** Who sent someone here to confirm their address. */
  from: parseAsStringLiteral(["github"]),
  /** Someone is signed in already, and can now let Refracto use their account. */
  connect: parseAsStringLiteral([GITHUB]),
  problem: parseAsStringLiteral(["interrupted", "no-account", "unavailable"])
}

export function SignInPage() {
  const [{ by, confirm, from, connect, problem, ...params }, setParams] = useQueryStates(PARAMS)
  const page = findPage(params.page, location.origin)
  const openEmail = () => setParams({ by: "email", confirm: null, problem: null }, { history: "push" })
  const startAgain = () => setParams({ by: null, confirm: null, from: null, problem: "interrupted" })

  // The server decides anew what this person may see, so the whole app has to load again.
  const openApp = () => location.assign(page)

  if (connect) {
    return <ConnectGitHub page={page} />
  }

  if (problem === "unavailable") {
    return <NotWorking onRetry={() => setParams({ problem: null })} />
  }

  const shownProblem = confirm ? "interrupted" : problem

  // The page of the terminal has the same buttons, next to the code.
  const start =
    new URL(page).pathname === TERMINAL_PAGE ? (
      <Navigate to={TERMINAL_PAGE} search={shownProblem ? { problem: shownProblem } : {}} replace />
    ) : (
      <ChooseWay page={page} problem={shownProblem} onEmail={openEmail} />
    )

  if (confirm) {
    return (
      <ConfirmEmail
        onSignedIn={() => (from === "github" ? location.assign(connectOfferUrl(page)) : openApp())}
        onBack={() => setParams({ confirm: null, from: null })}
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
