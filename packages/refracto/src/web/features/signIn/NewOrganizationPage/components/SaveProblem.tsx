import type { ReactNode } from "react"
import { describeError } from "../../../../shared/api/describeError.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"

export interface SaveProblemProps {
  /** Undefined while nothing went wrong. */
  error: unknown
  /** What didn't happen. */
  children: ReactNode
}

export function SaveProblem({ error, children }: SaveProblemProps) {
  if (!error) {
    return null
  }

  const { message, isNotImplemented } = describeError(error)

  return (
    <InlineMessage intent={isNotImplemented ? "info" : "error"}>{isNotImplemented ? message : children}</InlineMessage>
  )
}
