import type { Change, RunDetails, Shot } from "../../../../../../../review/model.ts"
import { InlineMessage } from "../../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useInspectorStyles } from "./Inspector.styles.ts"
import { ShotDetails } from "./ShotDetails.tsx"
import { WhatChanged } from "./WhatChanged.tsx"

export interface VisualTabProps {
  run: RunDetails
  change: Change
  shot: Shot
}

export function VisualTab({ run, change, shot }: VisualTabProps) {
  const classes = useInspectorStyles()

  return (
    <div className={classes.visual}>
      <WhatChanged change={change} shot={shot} />
      {change.isUnstable && !change.flaky && (
        <InlineMessage intent="warning" title="This story keeps moving.">
          Two pictures of it didn’t match each other.
        </InlineMessage>
      )}
      <ShotDetails shot={shot} owner={change.owner} capturedAt={run.startedAt} browser={run.browser} />
    </div>
  )
}
