import { Body1, Body1Strong, Card, mergeClasses } from "@fluentui/react-components"
import { Checkmark48Regular, SubtractCircle20Regular } from "@fluentui/react-icons"
import type { StoryFailure, TestResult, TestStep } from "../../../../../../../review/model.ts"
import { InlineMessage } from "../../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { Placeholder } from "../../../../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { StatusIcon } from "../../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { capitalize, formatDuration } from "../../../../../../shared/format.ts"
import { useTestsTabStyles } from "./TestsTab.styles.ts"

export interface TestsTabProps {
  test: TestResult | null
  /** Set when the story failed before its test could run. */
  failure: StoryFailure | null
  /** The story has a change to decide on, and its failure is already on the main branch. */
  isOldFailure?: boolean
}

export function TestsTab({ test, failure, isOldFailure = false }: TestsTabProps) {
  const classes = useTestsTabStyles()
  const note = isOldFailure && (
    <InlineMessage intent="info" title="Already failing on main.">
      It doesn’t block this change.
    </InlineMessage>
  )

  if (failure) {
    return (
      <div className={classes.root}>
        {note}
        <FailureCard {...failure} />
      </div>
    )
  }

  if (!test) {
    return (
      <div className={classes.root}>
        <Placeholder isSmall icon={<Checkmark48Regular />} title="No interaction test">
          This story only takes a picture.
        </Placeholder>
      </div>
    )
  }

  const steps: readonly TestStep[] =
    test.steps.length > 0
      ? test.steps
      : [{ label: "Interaction test", status: test.failedCount > 0 ? "failed" : "passed", durationMs: null }]

  return (
    <div className={classes.root}>
      {note}
      <ol className={classes.steps}>
        {steps.map(({ label, status, durationMs }) => (
          <li key={label} className={mergeClasses(classes.step, status === "skipped" && classes.skipped)}>
            <span aria-hidden className={classes.line} />
            <span className={classes.icon}>
              {status === "skipped" ? (
                <SubtractCircle20Regular title="Skipped" />
              ) : (
                <StatusIcon status={status} aria-label={capitalize(status)} />
              )}
            </span>
            {status === "failed" ? <Body1Strong>{label}</Body1Strong> : <Body1>{label}</Body1>}
            {durationMs !== null && <Quiet isSmall>{formatDuration(durationMs)}</Quiet>}
          </li>
        ))}
      </ol>
      {test.message && <FailureCard {...test.message} />}
    </div>
  )
}

function FailureCard({ title, details }: { title: string; details: string }) {
  const classes = useTestsTabStyles()

  return (
    <Card appearance="filled-alternative" className={classes.message}>
      <Body1Strong>{title}</Body1Strong>
      <Quiet className={classes.details}>{details}</Quiet>
    </Card>
  )
}
