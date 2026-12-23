import { Body1, Body1Strong, Button, Card, Dropdown, Option } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import type { RunSummary, TeamMember } from "../../../../../review/model.ts"
import { useAssignReviewerMutation } from "../../../../shared/api/reviewApi.ts"
import { PictureStack } from "../../../../shared/components/PictureStack/PictureStack.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { describeSize } from "../../../../shared/state/review.ts"
import { useAssignableRunStyles } from "./AssignableRun.styles.ts"

export interface AssignableRunProps {
  run: RunSummary
  team: readonly TeamMember[]
}

/** A run that waits for a review, and who should do it. */
export function AssignableRun({ run, team }: AssignableRunProps) {
  const classes = useAssignableRunStyles()
  const navigate = useNavigate()
  const attempt = useAttempt()
  const ageOf = useAge()
  const { nameOf } = useMe()
  const [assignReviewer] = useAssignReviewerMutation()
  const { id, title, author, reviewer, preview, startedAt } = run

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
      <Dropdown
        aria-label={`Reviewer for ${title}`}
        placeholder="Choose a reviewer"
        value={reviewer ? nameOf(reviewer) : ""}
        selectedOptions={reviewer ? [reviewer.id] : []}
        className={classes.reviewer}
        onClick={(event) => event.stopPropagation()}
        onOptionSelect={(event, { optionValue: personId }) => {
          event.stopPropagation()

          if (personId) {
            void attempt(() => assignReviewer({ runId: id, personId }).unwrap())
          }
        }}
      >
        {team.map(({ person }) => (
          <Option key={person.id} value={person.id} text={person.name}>
            {nameOf(person)}
          </Option>
        ))}
      </Dropdown>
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
