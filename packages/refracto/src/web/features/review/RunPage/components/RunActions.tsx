import type { RunDetails } from "../../../../../review/model.ts"
import { OpenNewestRunButton } from "./OpenNewestRunButton.tsx"
import { RunAgainButton } from "./RunAgainButton.tsx"
import { SubmitReview } from "./SubmitReview/SubmitReview.tsx"

export interface RunActionsProps {
  run: RunDetails
  isInReview: boolean
  isSubmitting: boolean
  onSubmittingChange: (isSubmitting: boolean) => void
}

/** The one thing to do with a run as a whole. */
export function RunActions({ run, isInReview, isSubmitting, onSubmittingChange }: RunActionsProps) {
  if (run.outcome === "failed") {
    return <RunAgainButton runId={run.id} />
  }

  if (run.replacedBy) {
    return <OpenNewestRunButton runId={run.replacedBy} />
  }

  return isInReview && <SubmitReview run={run} isOpen={isSubmitting} onOpenChange={onSubmittingChange} />
}
