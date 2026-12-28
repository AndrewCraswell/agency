import { Button } from "@fluentui/react-components"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"

export interface OpenNewestRunButtonProps {
  /** The run that replaced the one on the page. */
  runId: string
}

export function OpenNewestRunButton({ runId }: OpenNewestRunButtonProps) {
  const newestRunLink = usePageLink({ to: "/runs/$runId", params: { runId } })

  return (
    <Button as="a" appearance="primary" {...newestRunLink}>
      Open newest run
    </Button>
  )
}
