import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { useFindTerminalQuery } from "../../../../shared/api/signInApi.ts"
import { FirstScene } from "../../components/FirstScene.tsx"
import { NotWorking } from "../../components/NotWorking.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { findProblem } from "../terminalProblem.ts"
import { ConfirmTerminal } from "./ConfirmTerminal.tsx"
import { EnterTerminalCode } from "./EnterTerminalCode.tsx"
import { TerminalEnded, type TerminalEnd } from "./TerminalEnded.tsx"

export interface FindTerminalProps {
  code: string
  /** Someone typed a code after all. */
  onFound: (code: string) => void
  onEnd: (end: TerminalEnd | "signedIn") => void
}

/** Finds out whose terminal shows the code. */
export function FindTerminal({ code, onFound, onEnd }: FindTerminalProps) {
  const { data: terminal, error, fulfilledTimeStamp = 0, refetch } = useFindTerminalQuery(code)

  if (terminal) {
    return (
      <ConfirmTerminal
        code={code}
        terminal={terminal}
        endsAt={fulfilledTimeStamp + terminal.secondsLeft * 1000}
        onEnd={onEnd}
      />
    )
  }

  if (!error) {
    return (
      <SignInLayout title={null} scene={<FirstScene />}>
        <Skeleton aria-label="Looking for your terminal">
          <SkeletonItem size={128} />
        </Skeleton>
      </SignInLayout>
    )
  }

  const { reason, waitSeconds } = findProblem(error)

  switch (reason) {
    case "used":
    case "stopped":
      return <TerminalEnded end={reason} />
    case "tooManyTries":
      return <EnterTerminalCode waitSeconds={waitSeconds} onFound={onFound} onEnd={onEnd} />
    case null:
      return <NotWorking onRetry={refetch} />
    case "wrongCode":
    case "expired":
    case "declined":
      // The terminal wrote this code into the link, so it was right once. The server forgets old ones.
      return <TerminalEnded end="expired" />
  }
}
