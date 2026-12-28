import { useLocation } from "@tanstack/react-router"
import { useState } from "react"
import { match } from "ts-pattern"
import { readCode } from "../../../../review/terminalSignIn.ts"
import { EnterTerminalCode } from "./components/EnterTerminalCode.tsx"
import { FindTerminal } from "./components/FindTerminal.tsx"
import { SignedIn } from "./components/SignedIn.tsx"
import { TerminalEnded, type TerminalEnd } from "./components/TerminalEnded.tsx"
import { forgetCode, readKeptCode } from "./keptCode.ts"

type Step =
  | { name: "enter" }
  | { name: "confirm"; code: string }
  | { name: "ended"; end: TerminalEnd }
  | { name: "signedIn" }

/** Comes after `refracto login`. The terminal opens it with a code, or shows people where to type one. */
export function TerminalPage() {
  const code = useLocation({ select: ({ hash }) => readCode(hash) })

  // Another link in the same tab starts from the beginning.
  return <TerminalSteps key={code} linkedCode={code} />
}

function TerminalSteps({ linkedCode }: { linkedCode: string }) {
  const [step, setStep] = useState<Step>(() => {
    const code = linkedCode || readKeptCode()

    return code ? { name: "confirm", code } : { name: "enter" }
  })

  const openCode = (code: string) => setStep({ name: "confirm", code })

  function finish(end: TerminalEnd | "signedIn") {
    forgetCode()
    setStep(end === "signedIn" ? { name: "signedIn" } : { name: "ended", end })
  }

  return match(step)
    .with({ name: "enter" }, () => <EnterTerminalCode onFound={openCode} onEnd={finish} />)
    .with({ name: "confirm" }, ({ code }) => <FindTerminal code={code} onFound={openCode} onEnd={finish} />)
    .with({ name: "signedIn" }, () => <SignedIn />)
    .with({ name: "ended" }, ({ end }) => <TerminalEnded end={end} />)
    .exhaustive()
}
