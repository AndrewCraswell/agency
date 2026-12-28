import { useLocation } from "@tanstack/react-router"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import { useState } from "react"
import { match } from "ts-pattern"
import { CONNECT_PARAMETER, readCode } from "../../../../review/terminalSignIn.ts"
import type { TerminalAnswer } from "./components/ConfirmTerminal.tsx"
import { EnterTerminalCode } from "./components/EnterTerminalCode.tsx"
import { FindTerminal } from "./components/FindTerminal.tsx"
import { GitHubNotAnswering } from "./components/GitHubNotAnswering.tsx"
import { SignedIn } from "./components/SignedIn.tsx"
import { TerminalEnded } from "./components/TerminalEnded.tsx"
import { WaitForConnection } from "./components/WaitForConnection.tsx"
import { forgetCode, readKeptCode } from "./keptCode.ts"

type Step =
  | { name: "enter" }
  | { name: "confirm"; code: string; hasFailed: boolean }
  | { name: "connecting"; code: string }
  | TerminalAnswer

/** What GitHub led back with. */
const OUTCOMES = ["connecting", "declined", "interrupted", "unavailable"] as const

/** Comes after `refracto login` and `refracto connect`. The terminal opens it with a code, or shows people where to type one. */
export function TerminalPage() {
  const code = useLocation({ select: ({ hash }) => readCode(hash) })

  // Another link in the same tab starts from the beginning.
  return <TerminalSteps key={code} linkedCode={code} />
}

function TerminalSteps({ linkedCode }: { linkedCode: string }) {
  const [{ connection, [CONNECT_PARAMETER]: connects }] = useQueryStates({
    connection: parseAsStringLiteral(OUTCOMES),
    [CONNECT_PARAMETER]: parseAsString
  })

  const isConnection = connection !== null || connects !== null

  const [step, setStep] = useState<Step>(() => {
    const code = linkedCode || readKeptCode()

    if (!code) {
      return { name: "enter" }
    }

    return connection === "connecting"
      ? { name: "connecting", code }
      : { name: "confirm", code, hasFailed: connection !== null }
  })

  const openCode = (code: string) => setStep({ name: "confirm", code, hasFailed: false })

  function finish(answer: TerminalAnswer) {
    // Someone who waits for GitHub still needs the code.
    if (answer.name !== "notAnswering") {
      forgetCode()
    }

    setStep(answer)
  }

  function retry() {
    const code = linkedCode || readKeptCode()
    setStep(code ? { name: "confirm", code, hasFailed: false } : { name: "ended", end: "expired", isConnection: true })
  }

  return match(step)
    .with({ name: "enter" }, () => <EnterTerminalCode onFound={openCode} onEnd={finish} />)
    .with({ name: "confirm" }, ({ code, hasFailed }) => (
      <FindTerminal code={code} isConnection={isConnection} hasFailed={hasFailed} onFound={openCode} onEnd={finish} />
    ))
    .with({ name: "connecting" }, ({ code }) => (
      <WaitForConnection code={code} onFound={openCode} onEnd={finish} onRetry={retry} />
    ))
    .with({ name: "notAnswering" }, () => <GitHubNotAnswering onRetry={retry} />)
    .with({ name: "signedIn" }, () => <SignedIn />)
    .with({ name: "ended" }, ({ end, isConnection: isForGitHub }) => (
      <TerminalEnded end={end} isConnection={isForGitHub} />
    ))
    .exhaustive()
}
