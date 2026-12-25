import { useState } from "react"
import type { RunDetails, RunSummary } from "../../../../../review/model.ts"
import { useGetRunsQuery } from "../../../../shared/api/reviewApi.ts"
import { RunAgainButton } from "./RunAgainButton.tsx"
import { RunBody } from "./RunBody.tsx"
import { RunHeader } from "./RunHeader.tsx"
import { SubmitReview } from "./SubmitReview/SubmitReview.tsx"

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

  return (
    <>
      <RunHeader
        run={known}
        isInReview={isReview}
        actions={
          run?.outcome === "failed" ? (
            <RunAgainButton runId={runId} />
          ) : (
            run && isReview && <SubmitReview run={run} isOpen={isSubmitting} onOpenChange={setIsSubmitting} />
          )
        }
      />
      <RunBody run={run} onFinished={() => setIsSubmitting(true)} />
    </>
  )
}

function isInReview(run: RunDetails | RunSummary): boolean {
  // Only the whole run has the stories that already fail on the main branch, which the counts leave out.
  return "changes" in run
    ? run.changes.length > 0 && run.outcome !== "capturing" && run.outcome !== "failed"
    : run.counts.changed > 0
}
