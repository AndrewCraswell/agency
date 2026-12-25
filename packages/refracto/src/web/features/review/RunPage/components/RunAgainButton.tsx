import { Button, Spinner } from "@fluentui/react-components"
import { ArrowClockwise20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useRunAgainMutation } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"

export interface RunAgainButtonProps {
  runId: string
}

/** Starts a failed run again, and opens the new one. */
export function RunAgainButton({ runId }: RunAgainButtonProps) {
  const navigate = useNavigate()
  const attempt = useAttempt()
  const [runAgain, { isLoading }] = useRunAgainMutation()

  const handleRunAgain = () =>
    attempt(async () => {
      const next = await runAgain(runId).unwrap()
      await navigate({ to: "/runs/$runId", params: { runId: next.runId } })
    })

  return (
    <Button
      appearance="primary"
      icon={isLoading ? <Spinner size="tiny" aria-hidden /> : <ArrowClockwise20Regular />}
      disabledFocusable={isLoading}
      onClick={handleRunAgain}
    >
      {isLoading ? "Starting" : "Run again"}
    </Button>
  )
}
