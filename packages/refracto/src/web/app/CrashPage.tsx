import { Button } from "@fluentui/react-components"
import { ErrorCircle48Regular } from "@fluentui/react-icons"
import type { FallbackProps } from "react-error-boundary"
import { Placeholder } from "../shared/components/Placeholder/Placeholder.tsx"

/** Shows when the app itself breaks. Nothing is lost, because unfinished reviews stay on this device. */
export function CrashPage({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <Placeholder
      isPageTitle
      isFailure
      icon={<ErrorCircle48Regular />}
      title="Refracto stopped working"
      actions={
        <Button appearance="primary" onClick={resetErrorBoundary}>
          Try again
        </Button>
      }
    >
      {error instanceof Error ? error.message : "Something unexpected happened."} Your decisions are saved on this
      device.
    </Placeholder>
  )
}
