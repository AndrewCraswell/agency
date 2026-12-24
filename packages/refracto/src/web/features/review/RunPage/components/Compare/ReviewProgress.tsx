import { Body1Strong, ProgressBar } from "@fluentui/react-components"
import type { RunSummary } from "../../../../../../review/model.ts"
import { formatNumber } from "../../../../../shared/format.ts"
import type { Review } from "../../../useReview.ts"
import { useReviewProgressStyles } from "./ReviewProgress.styles.ts"

export interface ReviewProgressProps {
  run: RunSummary
  review: Review
}

/** How many of the run's screenshots have a decision, and how many still wait for one. */
export function ReviewProgress({ run, review }: ReviewProgressProps) {
  const classes = useReviewProgressStyles()
  const { changed, open } = review.counts
  const decided = changed - open
  const isGoing = review.isLive && changed > 0
  const finishedColor = run.outcome === "rejected" ? "error" : "success"

  return (
    <div className={classes.root}>
      <ProgressBar
        thickness="large"
        value={decided}
        max={changed}
        color={isGoing ? "brand" : finishedColor}
        aria-label="Reviewed"
        aria-valuetext={`${decided} of ${changed} reviewed`}
      />
      {review.isLive && open > 0 && <Body1Strong className={classes.left}>{formatNumber(open)} left</Body1Strong>}
    </div>
  )
}
