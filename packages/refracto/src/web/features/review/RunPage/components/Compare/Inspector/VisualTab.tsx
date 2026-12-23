import type { Change, RunDetails, Shot } from "../../../../../../../review/model.ts"
import { InlineMessage } from "../../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import type { Review } from "../../../../useReview.ts"
import { ChangeComments } from "./ChangeComments.tsx"
import { useInspectorStyles } from "./Inspector.styles.ts"
import { ShotDetails } from "./ShotDetails.tsx"
import { SimilarChanges } from "./SimilarChanges.tsx"
import { WhatChanged } from "./WhatChanged.tsx"

export interface VisualTabProps {
  run: RunDetails
  change: Change
  shot: Shot
  review: Review
  onOpenChange: (change: Change) => void
}

export function VisualTab({ run, change, shot, review, onOpenChange }: VisualTabProps) {
  const classes = useInspectorStyles()

  return (
    <div className={classes.visual}>
      <WhatChanged change={change} shot={shot} />
      {change.isUnstable && !change.flaky && (
        <InlineMessage intent="warning" title="This story keeps moving.">
          Two pictures of it didn’t match each other.
        </InlineMessage>
      )}
      {change.flaky && (
        <InlineMessage intent="info" title={change.flaky.evidence ? "Flaky." : "You marked this as flaky."}>
          {change.flaky.evidence
            ? `It changed on its own in ${change.flaky.evidence}, so it doesn’t block.`
            : "It doesn’t block, and its baseline stays the same."}
        </InlineMessage>
      )}
      <SimilarChanges run={run} change={change} review={review} onOpenChange={onOpenChange} />
      <ChangeComments comments={run.comments.filter(({ changeId }) => changeId === change.id)} />
      <ShotDetails shot={shot} owner={change.owner} capturedAt={run.startedAt} />
    </div>
  )
}
