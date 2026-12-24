import { ProgressBar } from "@fluentui/react-components"
import type { RunSummary } from "../../../../../../review/model.ts"
import type { Review } from "../../../useReview.ts"

export interface ReviewProgressProps {
  run: RunSummary
  review: Review
}

/** How many of the run's screenshots have a decision. */
export function ReviewProgress({ run, review }: ReviewProgressProps) {
  const { changed, open } = review.counts
  const decided = changed - open
  const isGoing = review.isLive && changed > 0
  const finishedColor = run.outcome === "rejected" ? "error" : "success"

  return (
    <ProgressBar
      thickness="large"
      value={decided}
      max={changed}
      color={isGoing ? "brand" : finishedColor}
      aria-label="Reviewed"
      aria-valuetext={`${decided} of ${changed} reviewed`}
    />
  )
}
