import { Button, Spinner } from "@fluentui/react-components"
import { ArrowCounterclockwise20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { sumBy } from "es-toolkit"
import type { RunDetails } from "../../../../../../review/model.ts"
import { useWithdrawReviewMutation } from "../../../../../shared/api/reviewApi.ts"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { formatNumber } from "../../../../../shared/format.ts"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { useCommentsPanel } from "../../../useCommentsPanel.ts"
import type { Review } from "../../../useReview.ts"
import { useSubmitReviewStyles } from "./SubmitReview.styles.ts"
import { SubmitReviewDialog } from "./SubmitReviewDialog.tsx"

export interface SubmitReviewProps {
  run: RunDetails
  review: Review
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** The one thing that this person can do next: go on, submit, or change what they submitted. */
export function SubmitReview({ run, review, isOpen, onOpenChange }: SubmitReviewProps) {
  const classes = useSubmitReviewStyles()
  const navigate = useNavigate()
  const save = useSave()
  const { search } = useCommentsPanel()
  const [withdrawReview, { isLoading }] = useWithdrawReviewMutation()
  const next = review.ordered.find(review.isWaiting)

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

  if (!review.isLive) {
    return null
  }

  if (next) {
    return (
      <Hint isDescription label="Go to the next one">
        <Button
          appearance="subtle"
          className={classes.left}
          onClick={() =>
            navigate({ to: "/runs/$runId/$changeId", params: { runId: run.id, changeId: next.id }, search })
          }
        >
          {formatNumber(sumBy(review.open, ({ size }) => size))} left
        </Button>
      </Hint>
    )
  }

  return <SubmitReviewDialog run={run} review={review} isOpen={isOpen} onOpenChange={onOpenChange} />
}
