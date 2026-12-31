import type { RunDetails } from "../../../../../../review/model.ts"
import { useReview } from "../../../useReview.ts"
import { ChangeReview } from "./ChangeReview.tsx"
import { ReviewObstacleDialog } from "./ReviewObstacleDialog.tsx"
import { SubmitReviewDialog } from "./SubmitReviewDialog.tsx"
import { useSendReview } from "./useSendReview.ts"

export interface SubmitReviewProps {
  run: RunDetails
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** Submits a review once nothing waits for a decision, or reopens the one that this person submitted. */
export function SubmitReview({ run, isOpen, onOpenChange }: SubmitReviewProps) {
  const review = useReview(run)
  const sending = useSendReview(run, review)
  const { obstacle } = sending

  // Where nobody has to decide, there is only something to submit once someone did.
  const isEmpty = run.outcome === "unchanged" && review.counts.changed === 0

  if (review.myAnswer) {
    return run.canChangeReview && <ChangeReview runId={run.id} />
  }

  if (!review.isLive || review.counts.open > 0 || isEmpty) {
    return null
  }

  return (
    <>
      <SubmitReviewDialog
        run={run}
        review={review}
        sending={sending}
        isOpen={isOpen && obstacle === null}
        onOpenChange={onOpenChange}
      />
      {obstacle && <ReviewObstacleDialog run={run} review={review} sending={sending} obstacle={obstacle} />}
    </>
  )
}
