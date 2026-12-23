import { Button, Spinner } from "@fluentui/react-components"
import { PlugDisconnected48Regular } from "@fluentui/react-icons"
import { describeError } from "../../api/describeError.ts"
import { Placeholder } from "../Placeholder/Placeholder.tsx"

export interface LoadErrorProps {
  /** What didn't load, such as "Your runs". */
  subject: string
  error: unknown
  isRetrying: boolean
  onRetry: () => void
}

export function LoadError({ subject, error, isRetrying, onRetry }: LoadErrorProps) {
  return (
    <Placeholder
      isFailure
      icon={<PlugDisconnected48Regular />}
      title={`${subject} didn’t load`}
      actions={
        <Button
          appearance="primary"
          icon={isRetrying ? <Spinner size="tiny" /> : undefined}
          disabledFocusable={isRetrying}
          onClick={onRetry}
        >
          {isRetrying ? "Trying again" : "Try again"}
        </Button>
      }
    >
      {describeError(error).message} Your decisions are saved on this device.
    </Placeholder>
  )
}
