import { Card, CardFooter, mergeClasses, Subtitle2 } from "@fluentui/react-components"
import type { OpenIssue, Problem } from "../../../../review/model.ts"
import { useCoverLinkStyles } from "../CoverLink/CoverLink.styles.ts"
import { CoverLink } from "../CoverLink/CoverLink.tsx"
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
  const cover = useCoverLinkStyles()

  return (
    <Card focusMode="off" aria-label={problem.title} className={mergeClasses(cover.card, classes.card)}>
      <IssueCloseup problem={problem} issue={issue} height={188} />
      <CardFooter className={classes.footer}>
        <CoverLink
          address={{
            to: "/accessibility/$problemId",
            params: { problemId: problem.id },
            search: { issue: issue.id }
          }}
        >
          <Subtitle2 block wrap={false} truncate className={classes.title}>
            {problem.title}
          </Subtitle2>
        </CoverLink>
        <span className={classes.facts}>
          <IssueLevel level={problem.level} />
          <Quiet isTruncated>{scope}</Quiet>
        </span>
      </CardFooter>
    </Card>
  )
}
