import { Body1Strong, Card, tokens } from "@fluentui/react-components"
import { Image24Regular, SubtractCircle24Regular } from "@fluentui/react-icons"
import type { StoryFailure, TestResult } from "../../../../../../../review/model.ts"
import { InlineMessage } from "../../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { formatSeconds } from "../../../../../../shared/format.ts"
import { TestFailureCard } from "../TestFailureCard/TestFailureCard.tsx"
import { countSteps } from "../testResults.ts"
import { EmptyTab } from "./EmptyTab.tsx"
import { TallyStrip } from "./TallyStrip.tsx"
import { useTestsTabStyles } from "./TestsTab.styles.ts"
import { TestSteps } from "./TestSteps.tsx"

export interface TestsTabProps {
  test: TestResult | null
  /** Set when the story itself failed, so that its test never ran or never ended. */
  failure: StoryFailure | null
  /** The story isn't there any more, so nobody knows whether it had a test. */
  isRemoved?: boolean
  /** There is a picture, so the reason why the test failed is below that one. */
  hasPicture?: boolean
  /** The failure keeps this person from approving the screenshot. */
  isBlocking?: boolean
  /** The story has a change to decide on, and its failure is already on the main branch. */
  isOldFailure?: boolean
}

export function TestsTab(props: TestsTabProps) {
  const { test, failure, isRemoved = false, hasPicture = true, isBlocking = false, isOldFailure = false } = props
  const classes = useTestsTabStyles()

  if (isRemoved) {
    return (
      <div className={classes.root}>
        <EmptyTab icon={<SubtractCircle24Regular />} title="This story is gone" />
      </div>
    )
  }

  if (!test && !failure) {
    return (
      <div className={classes.root}>
        <EmptyTab icon={<Image24Regular />} title="No interaction test">
          Add a play function to test this story.
        </EmptyTab>
      </div>
    )
  }

  return (
    <div className={classes.root}>
      {isOldFailure && (
        <InlineMessage intent="info" title="Already failing on main.">
          It doesn’t block this change.
        </InlineMessage>
      )}
      {test && <Result {...test} />}
      {isBlocking && !failure && (
        <InlineMessage intent="error">Can’t be approved until this test passes.</InlineMessage>
      )}
      {!hasPicture && test?.message && <TestFailureCard message={test.message} details={test.details} />}
      {failure && (
        <Card appearance="filled-alternative" className={classes.failure}>
          <Body1Strong>{failure.title}</Body1Strong>
          <Quiet className={classes.details}>{failure.details}</Quiet>
        </Card>
      )}
    </div>
  )
}

function Result({ hasFailed, details }: TestResult) {
  // An older run only knows whether the whole test passed.
  if (!details) {
    const status = hasFailed ? "failed" : "passed"

    return (
      <TestSteps
        renderMs={null}
        leftOutCount={0}
        steps={[{ label: "Interaction test", status, durationMs: null, depth: 0 }]}
      />
    )
  }

  const { passed, failed, skipped } = countSteps(details)

  return (
    <>
      <TallyStrip
        tallies={[
          { label: "Passed", value: `${passed}`, color: tokens.colorStatusSuccessForeground1 },
          { label: "Failed", value: `${failed}`, color: tokens.colorStatusDangerForeground1 },
          { label: "Skipped", value: `${skipped}`, color: tokens.colorNeutralForeground3 },
          { label: "Time", value: formatSeconds(details.durationMs) }
        ]}
      />
      <TestSteps {...details} />
    </>
  )
}
