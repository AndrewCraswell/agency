import { useState } from "react"
import type { RunDetails } from "../../../../../review/model.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { useMyAnswer } from "../../../../shared/hooks/useMyAnswer.ts"
import { useRunMessagesStyles } from "./RunMessages.styles.ts"
import { describeWaiting, findStanding } from "./SubmitReview/SubmitReview.utils.ts"

export interface RunMessagesProps {
  run: RunDetails
}

/** What to know about a run before looking at its pictures. Most runs have nothing to say. */
export function RunMessages({ run }: RunMessagesProps) {
  const classes = useRunMessagesStyles()
  const { me } = useMe()
  const answer = useMyAnswer(run)
  const { against, quiet } = findStanding(run, me?.id)
  const [readRunId, setReadRunId] = useState<string | null>(null)

  // Someone else can hold up a run that this person approved.
  const isHeldUp = run.outcome === "rejected" && answer === "approved"
  const isUnfinished = answer !== null && (run.outcome === "review" || isHeldUp)

  return (
    <div className={classes.root}>
      {isUnfinished && (
        <InlineMessage
          intent={answer === "approved" ? "success" : "info"}
          title={answer === "approved" ? "You approved this run." : "You asked for changes."}
        >
          {describeWaiting([...against, ...quiet])}
        </InlineMessage>
      )}
      {run.note && readRunId !== run.id && (
        <InlineMessage intent="info" onDismiss={() => setReadRunId(run.id)}>
          {run.note}
        </InlineMessage>
      )}
    </div>
  )
}
