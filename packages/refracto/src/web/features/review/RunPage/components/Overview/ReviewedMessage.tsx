import type { RunDetails } from "../../../../../../review/model.ts"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useMe } from "../../../../../shared/hooks/useMe.ts"
import { useMyAnswer } from "../../../../../shared/hooks/useMyAnswer.ts"
import { describeWaiting, findStanding } from "../SubmitReview/SubmitReview.utils.ts"

export interface ReviewedMessageProps {
  run: RunDetails
}

/** Tells someone who submitted a review why the run isn't finished yet. */
export function ReviewedMessage({ run }: ReviewedMessageProps) {
  const { me } = useMe()
  const answer = useMyAnswer(run)
  const { against, quiet } = findStanding(run, me?.id)

  // Someone else can hold up a run that this person approved.
  const isHeldUp = run.outcome === "rejected" && answer === "approved"

  if (!answer || !(run.outcome === "review" || isHeldUp)) {
    return null
  }

  return (
    <InlineMessage
      intent={answer === "approved" ? "success" : "info"}
      title={answer === "approved" ? "You approved this run." : "You asked for changes."}
    >
      {describeWaiting([...against, ...quiet])}
    </InlineMessage>
  )
}
