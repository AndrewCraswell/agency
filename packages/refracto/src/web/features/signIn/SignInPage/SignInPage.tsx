import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import { ChooseWay } from "./components/ChooseWay.tsx"
import { ConfirmEmail } from "./components/ConfirmEmail.tsx"
import { EmailSignIn } from "./components/EmailSignIn.tsx"
import { NotWorking } from "./components/NotWorking.tsx"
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

  if (problem === "unavailable") {
    return <NotWorking onRetry={() => setParams({ problem: null })} />
  }

  if (confirm) {
    return (
      <ConfirmEmail
        onSignedIn={openApp}
        onBack={() => setParams({ confirm: null })}
        onTooLate={startAgain}
        start={<ChooseWay page={page} wasInterrupted onEmail={openEmail} />}
      />
    )
  }

  if (by === "email") {
    return <EmailSignIn page={page} onSignedIn={openApp} onBack={() => setParams({ by: null })} />
  }

  return <ChooseWay page={page} wasInterrupted={problem === "interrupted"} onEmail={openEmail} />
}
