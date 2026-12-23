import { ProgressBar } from "@fluentui/react-components"
import type { RunSummary } from "../../../../../review/model.ts"
import { useMyAnswer } from "../../../../shared/hooks/useMyAnswer.ts"
import { EMPTY_DRAFT, useDrafts } from "../../../../shared/state/drafts.ts"
import { countWithDraft } from "../../../../shared/state/review.ts"
import { useReviewProgressStyles } from "./ReviewProgress.styles.ts"

export interface ReviewProgressProps {
  run: RunSummary
}

/** How much of a run has a decision, as a line below its header. */
export function ReviewProgress({ run }: ReviewProgressProps) {
  const classes = useReviewProgressStyles()
  const draft = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const myAnswer = useMyAnswer(run)
  const { decided, open } = countWithDraft(run, draft)
  const total = decided + open
  const finishedColor = run.outcome === "rejected" ? "error" : "success"

  return (
    <ProgressBar
      thickness="medium"
      shape="square"
      value={decided}
      max={total}
      color={run.outcome === "review" && !myAnswer ? "brand" : finishedColor}
      aria-label="Reviewed"
      aria-valuetext={`${decided} of ${total} reviewed`}
      className={classes.bar}
    />
  )
}
