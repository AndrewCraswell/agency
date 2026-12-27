import { Button } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"

export interface OpenNewestRunButtonProps {
  /** The run that replaced the one on the page. */
  runId: string
}

export function OpenNewestRunButton({ runId }: OpenNewestRunButtonProps) {
  const navigate = useNavigate()

  return (
    <Button appearance="primary" onClick={() => navigate({ to: "/runs/$runId", params: { runId } })}>
      Open newest run
    </Button>
  )
}
