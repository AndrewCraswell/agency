import { Button, Spinner } from "@fluentui/react-components"
import { PlugDisconnected28Regular, PlugDisconnected48Regular } from "@fluentui/react-icons"
import { describeError } from "../../api/describeError.ts"
import { Placeholder } from "../Placeholder/Placeholder.tsx"

export interface LoadErrorProps {
  /** What didn't load, such as "Your runs". */
  subject: string
  error: unknown
  isRetrying: boolean
  /** For part of a page, where the rest still works. */
  isSmall?: boolean
  /** What people don't have to worry about. */
  comfort?: string
  onRetry: () => void
}

export function LoadError(props: LoadErrorProps) {
  const { subject, error, isRetrying, isSmall = false, onRetry } = props
  const { comfort = "Your decisions are saved on this device." } = props
  const { message, isAnswered } = describeError(error)

  return (
    <Placeholder
      isFailure
      isSmall={isSmall}
      icon={isSmall ? <PlugDisconnected28Regular /> : <PlugDisconnected48Regular />}
      title={`${subject} didn’t load`}
      actions={
        <Button
          appearance={isSmall ? "secondary" : "primary"}
          icon={isRetrying ? <Spinner size="tiny" aria-hidden /> : undefined}
          disabledFocusable={isRetrying}
          onClick={onRetry}
        >
          {isRetrying ? "Trying again" : "Try again"}
        </Button>
      }
    >
      {isSmall ? isAnswered && message : `${message} ${comfort}`}
    </Placeholder>
  )
}
