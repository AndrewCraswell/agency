import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Body1,
  Body1Strong,
  Button,
  Link
} from "@fluentui/react-components"
import { Open16Regular } from "@fluentui/react-icons"
import type { OpenIssue, Problem } from "../../../../../review/model.ts"
import { FactList } from "../../../../shared/components/FactList/FactList.tsx"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Thumbnail } from "../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { CodeFix } from "./CodeFix.tsx"
import { useIssueDetailsStyles } from "./IssueDetails.styles.ts"

export interface IssueDetailsProps {
  problem: Problem
  issue: OpenIssue
}

/** Who it affects first, then the fix. The technical details are one click away. */
export function IssueDetails({ problem, issue }: IssueDetailsProps) {
  const classes = useIssueDetailsStyles()
  const { fix } = issue
  const others = problem.isShared ? problem.issues.filter((other) => other !== issue) : []

  return (
    <div className={classes.root}>
      <section className={classes.section}>
        <Body1Strong as="h3" className={classes.heading}>
          Who it affects
        </Body1Strong>
        <Body1>{problem.affects}</Body1>
      </section>
      <section className={classes.fix}>
        <span className={classes.fixHeading}>
          <Body1Strong as="h3" className={classes.heading}>
            The fix
          </Body1Strong>
          {fix && (
            <Quiet isSmall isTruncated>
              {fix.file}
            </Quiet>
          )}
        </span>
        {fix ? <CodeFix fix={fix} /> : <Body1>Refracto can’t suggest one yet.</Body1>}
      </section>
      {others.length > 0 && (
        <section className={classes.others}>
          <Body1Strong as="h3" className={classes.heading}>
            It also fixes
          </Body1Strong>
          <span className={classes.pictures}>
            {others.map((other) => (
              <IssuePicture key={other.id} problemId={problem.id} issue={other} />
            ))}
          </span>
        </section>
      )}
      <section className={classes.section}>
        <Body1Strong as="h3" className={classes.heading}>
          The rule
        </Body1Strong>
        <Body1>{problem.need}</Body1>
        <Link href={problem.url} target="_blank" rel="noreferrer">
          {problem.standard} <Open16Regular className={classes.openIcon} />
        </Link>
      </section>
      <Accordion collapsible className={classes.accordion}>
        <AccordionItem value="details">
          <AccordionHeader>Details</AccordionHeader>
          <AccordionPanel>
            <FactList
              facts={[
                { term: "Found by", value: "axe-core" },
                { term: "Check", value: issue.rule },
                { term: "Element", value: issue.html },
                { term: "Owner", value: issue.component.owner?.name ?? "No owner" }
              ]}
            />
          </AccordionPanel>
        </AccordionItem>
      </Accordion>
    </div>
  )
}

interface IssuePictureProps {
  problemId: string
  issue: OpenIssue
}

function IssuePicture({ problemId, issue }: IssuePictureProps) {
  const classes = useIssueDetailsStyles()
  const { id, component, story, picture } = issue
  const link = usePageLink({ to: "/accessibility/$problemId", params: { problemId }, search: { issue: id } })

  return (
    <Hint label={`${component.name} ${story}`}>
      <Button as="a" {...link} appearance="transparent" className={classes.picture}>
        <Thumbnail picture={picture} kind={component.kind} />
      </Button>
    </Hint>
  )
}
