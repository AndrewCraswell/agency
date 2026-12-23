import { Body1Strong, mergeClasses } from "@fluentui/react-components"
import type { Reviewer, RunDetails, RunSummary } from "../../../../../review/model.ts"
import { useAge } from "../../../hooks/useAge.ts"
import { useMe } from "../../../hooks/useMe.ts"
import { MarkedAvatar } from "../../MarkedAvatar/MarkedAvatar.tsx"
import { describeSomeone } from "../../MentionText/MentionText.utils.ts"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { describeAnswer } from "../Reviewers.utils.ts"
import { ReviewerMenu } from "./ReviewerMenu.tsx"
import { useReviewerRowStyles } from "./ReviewerRow.styles.ts"

export interface ReviewerRowProps {
  run: RunDetails | RunSummary
  reviewer: Reviewer
  hasFocus: boolean
  /** Called before the person moves to the other group. */
  onMove: () => void
}

export function ReviewerRow({ run, reviewer, hasFocus, onMove }: ReviewerRowProps) {
  const classes = useReviewerRowStyles()
  const ageOf = useAge()
  const { me, isMe, nameOf } = useMe()
  const { person, state, reason } = reviewer
  const isWaiting = state === "waiting"
  const changes = "changes" in run ? run.changes : run.preview

  return (
    <li className={mergeClasses(classes.row, classes.quiet)}>
      <MarkedAvatar name={person.name} size={32} mark={isWaiting ? undefined : state} isQuiet={isWaiting} />
      <span className={classes.words}>
        <Body1Strong wrap={false} truncate>
          {nameOf(person)}
        </Body1Strong>
        <Quiet isSmall isTruncated>
          {isWaiting && !isMe(person)
            ? (reason ?? describeSomeone(person, { author: run.author, changes }))
            : describeAnswer(reviewer, me?.id, ageOf)}
        </Quiet>
      </span>
      {run.outcome === "review" && (
        <ReviewerMenu runId={run.id} reviewer={reviewer} hasFocus={hasFocus} onMove={onMove} />
      )}
    </li>
  )
}
