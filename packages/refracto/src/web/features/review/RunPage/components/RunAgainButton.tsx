import { Button, Spinner } from "@fluentui/react-components"
import { ArrowClockwise20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useRunAgainMutation } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"

export interface RunAgainButtonProps {
  runId: string
}

/** Starts a failed run again, and opens the new one. */
export function RunAgainButton({ runId }: RunAgainButtonProps) {
  const navigate = useNavigate()
  const notify = useNotify()
  const attempt = useAttempt()
  const [runAgain, { isLoading }] = useRunAgainMutation()

  const handleRunAgain = () =>
    attempt(async () => {
      const result = await runAgain(runId).unwrap()

      if (result.kind === "started") {
        await navigate({ to: "/runs/$runId", params: { runId: result.runId } })

        return
      }

      notify({ title: "A GitHub admin has to allow this first", intent: "warning" })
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
