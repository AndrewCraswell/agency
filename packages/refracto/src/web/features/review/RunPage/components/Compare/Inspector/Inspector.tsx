import { Tab, TabList } from "@fluentui/react-components"
import type { Issue, RunDetails, Shot } from "../../../../../../../review/model.ts"
import type { Screenshot } from "../../../../../../../review/verdicts.ts"
import type { Review } from "../../../../useReview.ts"
import type { Evidence } from "../useEvidence.ts"
import { AccessibilityTab } from "./AccessibilityTab.tsx"
import { useInspectorStyles } from "./Inspector.styles.ts"
import { ModePicker } from "./ModePicker.tsx"
import { TestsTab } from "./TestsTab.tsx"
import { VisualTab } from "./VisualTab.tsx"

export interface InspectorProps {
  run: RunDetails
  current: Screenshot
  review: Review
  evidence: Evidence
  onShot: (shot: Shot) => void
  onIgnoreIssue: (issue: Issue, reason: string) => void
}

/** What changed, and what the checks found. */
export function Inspector({ run, current, review, evidence, onShot, onIgnoreIssue }: InspectorProps) {
  const { change, shot } = current
  const { tab, activeIssueId, setTab, setActiveIssueId } = evidence
  const classes = useInspectorStyles()
  const newIssues = review.newIssuesIn(current)
  const block = review.isLive ? review.findBlock(current) : null

  return (
    <>
      <ModePicker
        key={change.id}
        shots={change.shots}
        kind={change.kind}
        current={shot}
        verdictOf={(other) => review.verdictOfShot({ change, shot: other })}
        onShot={onShot}
      />
      <TabList
        selectedValue={tab}
        className={classes.tabs}
        onTabSelect={(_, { value }) => {
          if (value === "tests" || value === "visual" || value === "accessibility") {
            setTab(value)
          }
        }}
      >
        <Tab value="visual">Visual</Tab>
        <Tab value="accessibility">Accessibility</Tab>
        <Tab value="tests">Tests</Tab>
      </TabList>
      {tab === "visual" && <VisualTab run={run} change={change} shot={shot} />}
      {tab === "accessibility" && (
        <AccessibilityTab
          current={current}
          rules={run.rules}
          newIssues={newIssues}
          activeIssueId={activeIssueId}
          reasonOf={(issue) => review.reasonOf(current, issue)}
          onActiveIssue={setActiveIssueId}
          onIgnore={review.isLive ? onIgnoreIssue : undefined}
        />
      )}
      {tab === "tests" && (
        <TestsTab
          test={shot.test}
          isRemoved={shot.isRemoved}
          hasPicture={shot.after !== null}
          failure={shot.hasFailed && !shot.test?.message ? change.failure : null}
          isBlocking={block?.tab === "tests"}
          isOldFailure={shot.hasFailed && change.failsOnMain && change.needsDecision}
        />
      )}
    </>
  )
}
