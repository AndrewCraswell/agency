import { Button, Spinner } from "@fluentui/react-components"
import { ArrowCounterclockwise20Regular } from "@fluentui/react-icons"
import type { RunDetails } from "../../../../../../review/model.ts"
import { useWithdrawReviewMutation } from "../../../../../shared/api/reviewApi.ts"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { useReview } from "../../../useReview.ts"
import { useSubmitReviewStyles } from "./SubmitReview.styles.ts"
import { SubmitReviewDialog } from "./SubmitReviewDialog.tsx"

export interface SubmitReviewProps {
  run: RunDetails
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** Submits a review once nothing waits for a decision, or reopens the one that this person submitted. */
export function SubmitReview({ run, isOpen, onOpenChange }: SubmitReviewProps) {
  const classes = useSubmitReviewStyles()
  const review = useReview(run)
  const save = useSave()
  const [withdrawReview, { isLoading }] = useWithdrawReviewMutation()

  if (review.myAnswer) {
    return (
      run.canChangeReview && (
        <Button
          icon={isLoading ? <Spinner size="tiny" aria-hidden /> : <ArrowCounterclockwise20Regular />}
          disabledFocusable={isLoading}
          className={classes.button}
          onClick={() => void save("Your review wasn’t reopened", () => withdrawReview(run.id).unwrap())}
        >
          Change your review
        </Button>
      )
    )
  }

  // Where nobody has to decide, there is only something to submit once someone did.
  const isEmpty = run.outcome === "unchanged" && review.counts.changed === 0

  if (!review.isLive || review.open.length > 0 || isEmpty) {
    return null
  }

  return <SubmitReviewDialog run={run} review={review} isOpen={isOpen} onOpenChange={onOpenChange} />
}
