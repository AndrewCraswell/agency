import { Button, Spinner } from "@fluentui/react-components"
import { CheckmarkCircle48Filled } from "@fluentui/react-icons"
import { useEffect } from "react"
import { useGetTerminalConnectionQuery } from "../../../../shared/api/signInApi.ts"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { forgetCode } from "../keptCode.ts"
import { useTerminalPageStyles } from "../TerminalPage.styles.ts"
import { findProblem } from "../terminalProblem.ts"
import { FindTerminal, type FindTerminalProps } from "./FindTerminal.tsx"
import { GitHubNotAnswering } from "./GitHubNotAnswering.tsx"
import { TerminalEnded } from "./TerminalEnded.tsx"

const ASKS_AGAIN_MS = 1000

export interface WaitForConnectionProps extends Pick<FindTerminalProps, "code" | "onEnd" | "onFound"> {
  /** Shows the code again, for someone who wants to try once more. */
  onRetry: () => void
}

/** Comes after GitHub. The terminal fetches its connection now, and this page says whether it got one. */
export function WaitForConnection({ code, onFound, onEnd, onRetry }: WaitForConnectionProps) {
  const { data: connection } = useGetTerminalConnectionQuery(code)
  const isConnecting = !connection || connection.state === "connecting"
  const { error } = useGetTerminalConnectionQuery(code, { pollingInterval: isConnecting ? ASKS_AGAIN_MS : 0 })
  const isConnected = connection?.state === "connected"

  useEffect(() => {
    if (isConnected) {
      forgetCode()
    }
  }, [isConnected])

  const { reason } = findProblem(error)

  if (reason) {
    return <TerminalEnded end={reason === "stopped" || reason === "used" ? reason : "expired"} isConnection />
  }

  switch (connection?.state) {
    case "connected":
      return <Connected account={connection.account} />
    case "waiting":
      return connection.problem === "unavailable" ? (
        <GitHubNotAnswering onRetry={onRetry} />
      ) : (
        <FindTerminal code={code} hasFailed isConnection onFound={onFound} onEnd={onEnd} />
      )
    case "connecting":
    case undefined:
      return (
        <SignInLayout icon={<Spinner size="large" aria-hidden />} title="Connecting GitHub…" scene={<FirstScene />} />
      )
  }
}

function Connected({ account }: { account: string | null }) {
  const classes = useTerminalPageStyles()

  return (
    <SignInLayout
      icon={<CheckmarkCircle48Filled className={classes.done} />}
      title="GitHub is connected"
      intro={
        <>
          Go back to your terminal.
          {account && (
            <>
              <br />
              You can approve there as {account}.
            </>
          )}
        </>
      }
      scene={<FirstScene />}
    >
      {/* The server decides which page comes first, so the whole app has to load. */}
      <Button as="a" href="/" size="large">
        Open Refracto
      </Button>
    </SignInLayout>
  )
}
