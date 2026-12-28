import { Body1, Body1Strong, Button, Card, mergeClasses, Subtitle2 } from "@fluentui/react-components"
import { Open20Regular, SearchInfo24Regular } from "@fluentui/react-icons"
import type { BuildFix, FirstRunProblem } from "../../../../../review/model.ts"
import { WORKFLOW_PATH } from "../../../../../review/workflowPath.ts"
import { CodeFile } from "../../SetupPage/components/CodeFile.tsx"
import { useFirstRunPageStyles } from "../FirstRunPage.styles.ts"
import { useBuildProblemStyles } from "./BuildProblem.styles.ts"

export interface BuildProblemProps {
  problem: Extract<FirstRunProblem, { kind: "storybookFailed" }>
}

/** Why Storybook didn't build: the likely fix first, and then what the build said. */
export function BuildProblem({ problem: { fix, log, logUrl } }: BuildProblemProps) {
  const pageClasses = useFirstRunPageStyles()
  const classes = useBuildProblemStyles()

  return (
    <div className={pageClasses.column}>
      {fix && <Fix fix={fix} />}
      <div className={classes.log}>
        <div className={classes.bar}>
          <Body1Strong as="h3" className={classes.title}>
            End of the log
          </Body1Strong>
          <Button as="a" appearance="subtle" icon={<Open20Regular />} href={logUrl} target="_blank" rel="noreferrer">
            Whole log
          </Button>
        </div>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Without a mouse, this is how to scroll it. */}
        <section aria-label="End of the log" tabIndex={0} className={classes.scroller}>
          <code className={classes.lines}>
            {log.map(({ text, isError }, index) => (
              <span key={index} className={mergeClasses(classes.line, isError && classes.error)}>
                {text}
              </span>
            ))}
          </code>
        </section>
      </div>
    </div>
  )
}

function Fix({ fix: { packageName, line, editUrl } }: { fix: BuildFix }) {
  const classes = useBuildProblemStyles()

  return (
    <Card className={classes.fix}>
      <div className={classes.heading}>
        <span aria-hidden className={classes.icon}>
          <SearchInfo24Regular />
        </span>
        <div className={classes.words}>
          <Subtitle2 as="h3" className={classes.title}>
            {packageName} has to be built first
          </Subtitle2>
          <Body1>Add this line under “with” in {WORKFLOW_PATH}.</Body1>
        </div>
        <Button as="a" appearance="primary" icon={<Open20Regular />} href={editUrl} target="_blank" rel="noreferrer">
          Edit on GitHub
        </Button>
      </div>
      <CodeFile lines={[{ text: line, isMarked: false }]} copyText={line} />
    </Card>
  )
}
