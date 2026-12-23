import { Body1, Body1Strong, Button, Card } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import type { RunSummary } from "../../../../../review/model.ts"
import { PictureStack } from "../../../../shared/components/PictureStack/PictureStack.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Reviewers } from "../../../../shared/components/Reviewers/Reviewers.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { describeSize } from "../../../../shared/state/review.ts"
import { useAssignableRunStyles } from "./AssignableRun.styles.ts"

export interface AssignableRunProps {
  run: RunSummary
}

/** A run that waits for a review, and who should do it. */
export function AssignableRun({ run }: AssignableRunProps) {
  const classes = useAssignableRunStyles()
  const navigate = useNavigate()
  const ageOf = useAge()
  const { id, title, author, preview, startedAt } = run

  const handleOpen = () => navigate({ to: "/runs/$runId", params: { runId: id } })

  return (
    <Card aria-label={title} focusMode="off" className={classes.card} onClick={handleOpen}>
      <PictureStack changes={preview} />
      <span className={classes.words}>
        <Body1Strong wrap={false} truncate>
          {title}
        </Body1Strong>
        <Quiet>{[author?.name, describeSize(run)].filter(Boolean).join(", ")}</Quiet>
      </span>
      <Body1 className={classes.age}>{ageOf(startedAt)}</Body1>
      <span className={classes.reviewers}>
        <Reviewers showsEveryone run={run} />
      </span>
      <Button
        onClick={(event) => {
          event.stopPropagation()
          void handleOpen()
        }}
      >
        Open
      </Button>
    </Card>
  )
}
