import { Body1Strong, Button, Card, Title3, tokens } from "@fluentui/react-components"
import { ArrowLeft20Regular, Warning24Filled } from "@fluentui/react-icons"
import type { Change, RunDetails } from "../../../../../review/model.ts"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { describeCause, haveAllNotLoaded, nameOf } from "../FirstPicturesPage.utils.ts"
import { useBrokenStoriesStyles } from "./BrokenStories.styles.ts"

export interface BrokenStoriesProps {
  run: RunDetails
  broken: readonly Change[]
  onBack: () => void
}

/** The stories that have no picture to approve, and what went wrong in each. */
export function BrokenStories({ run, broken, onBack }: BrokenStoriesProps) {
  const classes = useBrokenStoriesStyles()

  return (
    <>
      <div className={classes.top}>
        <Hint label="Back to all pictures">
          <Button appearance="subtle" icon={<ArrowLeft20Regular />} onClick={onBack} />
        </Hint>
        <Title3 as="h2" className={classes.title}>
          {haveAllNotLoaded(broken) ? "Didn’t load" : "Need a fix"}
        </Title3>
      </div>
      <ul className={classes.list}>
        {broken.map((change) => (
          <li key={change.id}>
            <Card orientation="horizontal" className={classes.card}>
              <span aria-hidden className={classes.picture}>
                <Warning24Filled color={tokens.colorStatusWarningForeground3} />
              </span>
              <span className={classes.words}>
                <Body1Strong truncate wrap={false} block>
                  {nameOf(change)}
                </Body1Strong>
                <Quiet isTruncated>{describeCause(change)}</Quiet>
              </span>
              <OpenStoryButton runId={run.id} change={change} />
            </Card>
          </li>
        ))}
      </ul>
    </>
  )
}

interface OpenStoryButtonProps {
  runId: string
  change: Change
}

function OpenStoryButton({ runId, change }: OpenStoryButtonProps) {
  const classes = useBrokenStoriesStyles()
  const link = usePageLink({ to: "/runs/$runId/$changeId", params: { runId, changeId: change.id } })

  return (
    <Button as="a" {...link} aria-label={`Open story ${nameOf(change)}`} className={classes.open}>
      Open story
    </Button>
  )
}
