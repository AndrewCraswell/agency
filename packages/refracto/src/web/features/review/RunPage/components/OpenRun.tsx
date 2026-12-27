import { useState } from "react"
import type { RunDetails, RunSummary } from "../../../../../review/model.ts"
import { useGetRunsQuery } from "../../../../shared/api/reviewApi.ts"
import { useEarlierDraft } from "../../useEarlierDraft.ts"
import { RunActions } from "./RunActions.tsx"
import { RunBody } from "./RunBody.tsx"
import { RunHeader } from "./RunHeader.tsx"

export interface OpenRunProps {
  runId: string
  /** Undefined while it loads. */
  run: RunDetails | undefined
}

/**
 * A run from the moment someone opens it. Its header often comes first, because the list of runs already has it. That
 * same header stays when the rest arrives, so whatever someone opened from it stays open.
 */
export function OpenRun({ runId, run }: OpenRunProps) {
  const { data: runs } = useGetRunsQuery()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const known = run ?? runs?.find(({ id }) => id === runId)
  const isReview = known !== undefined && isInReview(known)
  const isBringingDraft = useEarlierDraft(run)

  return (
    <>
      <RunHeader
        run={known}
        isInReview={isReview}
        actions={
          run && (
            <RunActions
              run={run}
              isInReview={isReview}
              isSubmitting={isSubmitting}
              onSubmittingChange={setIsSubmitting}
            />
          )
        }
      />
      <RunBody run={isBringingDraft ? undefined : run} onFinished={() => setIsSubmitting(true)} />
    </>
  )
}

function isInReview(run: RunDetails | RunSummary): boolean {
  // Only the whole run has the stories that already fail on the main branch, which the counts leave out.
  return "changes" in run
    ? run.changes.length > 0 && run.outcome !== "capturing" && run.outcome !== "failed"
    : run.counts.changed > 0
}
