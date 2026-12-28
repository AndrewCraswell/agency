import type { ReactElement } from "react"
import { describeError } from "../../../../shared/api/describeError.ts"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"

export interface SettingsProblemProps {
  /** For settings that Refracto can't save yet. */
  icon: ReactElement
  /** What didn't load. */
  subject?: string
  error: unknown
  isRetrying: boolean
  onRetry: () => void
}

/** Stands in for settings that didn't load, or that nobody can change yet. */
export function SettingsProblem(props: SettingsProblemProps) {
  const { icon, subject = "Your settings", error, isRetrying, onRetry } = props
  const { isNotImplemented, message } = describeError(error)

  return isNotImplemented ? (
    <Placeholder icon={icon} title={message}>
      It needs people to sign in first.
    </Placeholder>
  ) : (
    <LoadError subject={subject} comfort="Nothing is lost." error={error} isRetrying={isRetrying} onRetry={onRetry} />
  )
}
