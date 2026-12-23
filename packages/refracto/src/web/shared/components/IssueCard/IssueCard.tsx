import { Button, Card, CardFooter, Subtitle2 } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import type { OpenIssue, Problem } from "../../../../review/model.ts"
import { IssueLevel } from "../IssueLevel/IssueLevel.tsx"
import { Quiet } from "../Quiet/Quiet.tsx"
import { useIssueCardStyles } from "./IssueCard.styles.ts"
import { IssueCloseup } from "./IssueCloseup.tsx"

export interface IssueCardProps {
  problem: Problem
  issue: OpenIssue
  /** Who has it: the components, or the story. */
  scope: string
}

/** One thing that is wrong: seen close up, then named, then who has it. */
export function IssueCard({ problem, issue, scope }: IssueCardProps) {
  const classes = useIssueCardStyles()
  const navigate = useNavigate()

  const handleOpen = () =>
    navigate({
      to: "/accessibility/$problemId",
      params: { problemId: problem.id },
      search: { issue: issue.id }
    })

  return (
    <Card focusMode="off" aria-label={problem.title} className={classes.card} onClick={handleOpen}>
      <IssueCloseup problem={problem} issue={issue} height={188} />
      <CardFooter className={classes.footer}>
        <Button
          appearance="transparent"
          className={classes.title}
          onClick={(event) => {
            event.stopPropagation()
            void handleOpen()
          }}
        >
          <Subtitle2 wrap={false} truncate>
            {problem.title}
          </Subtitle2>
        </Button>
        <span className={classes.facts}>
          <IssueLevel level={problem.level} />
          <Quiet isTruncated>{scope}</Quiet>
        </span>
      </CardFooter>
    </Card>
  )
}
