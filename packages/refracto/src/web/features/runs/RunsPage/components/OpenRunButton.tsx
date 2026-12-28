import { Button } from "@fluentui/react-components"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"

export interface OpenRunButtonProps {
  runId: string
}

export function OpenRunButton({ runId }: OpenRunButtonProps) {
  return (
    <Button as="a" appearance="primary" {...usePageLink({ to: "/runs/$runId", params: { runId } })}>
      Open run
    </Button>
  )
}
