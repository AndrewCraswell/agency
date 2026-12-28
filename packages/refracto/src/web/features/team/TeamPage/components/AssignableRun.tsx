import { Body1, Body1Strong, Button, Card, mergeClasses } from "@fluentui/react-components"
import { useId } from "react"
import type { RunSummary } from "../../../../../review/model.ts"
import { useCoverLinkStyles } from "../../../../shared/components/CoverLink/CoverLink.styles.ts"
import { PictureStack } from "../../../../shared/components/PictureStack/PictureStack.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Reviewers } from "../../../../shared/components/Reviewers/Reviewers.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { describeSize } from "../../../../shared/state/review.ts"
import { useAssignableRunStyles } from "./AssignableRun.styles.ts"

export interface AssignableRunProps {
  run: RunSummary
}

/** A run that waits for a review, and who should do it. */
export function AssignableRun({ run }: AssignableRunProps) {
  const classes = useAssignableRunStyles()
  const cover = useCoverLinkStyles()
  const titleId = useId()
  const ageOf = useAge()
  const { id, title, author, preview, startedAt } = run

  const link = usePageLink({ to: "/runs/$runId", params: { runId: id } })

  return (
    <Card aria-label={title} focusMode="off" className={mergeClasses(cover.card, classes.card)}>
      <PictureStack changes={preview} />
      <span className={classes.words}>
        <Body1Strong id={titleId} wrap={false} truncate>
          {title}
        </Body1Strong>
        <Quiet>{[author?.name, describeSize(run)].filter(Boolean).join(", ")}</Quiet>
      </span>
      <Body1 className={classes.age}>{ageOf(startedAt)}</Body1>
      <span className={classes.reviewers}>
        <span className={classes.above}>
          <Reviewers run={run} />
        </span>
      </span>
      <Button as="a" {...link} aria-describedby={titleId} className={cover.button}>
        Open
      </Button>
    </Card>
  )
}
