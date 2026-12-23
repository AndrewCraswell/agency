import { Tab, TabList } from "@fluentui/react-components"
import type { Change, RunDetails, Shot } from "../../../../../../../review/model.ts"
import { formatPercent } from "../../../../../../shared/format.ts"
import type { EvidenceTab } from "../../../../../../shared/state/review.ts"
import type { Review } from "../../../../useReview.ts"
import { AccessibilityTab } from "./AccessibilityTab.tsx"
import { useInspectorStyles } from "./Inspector.styles.ts"
import { ModePicker } from "./ModePicker.tsx"
import { TestsTab } from "./TestsTab.tsx"
import { VisualTab } from "./VisualTab.tsx"

export interface InspectorProps {
  run: RunDetails
  change: Change
  shot: Shot
  review: Review
  tab: EvidenceTab
  activeIssueId: string | null
  onTab: (tab: EvidenceTab) => void
  onActiveIssue: (id: string) => void
  onShot: (shot: Shot) => void
  onOpenChange: (change: Change) => void
}

/** What changed, and what the checks found. */
export function Inspector(props: InspectorProps) {
  const { run, change, shot, review, tab, activeIssueId, onTab, onActiveIssue, onShot, onOpenChange } = props
  const classes = useInspectorStyles()
  const newIssueCount = review.newIssuesOf(change).length
  const failedCount = change.test?.failedCount ?? 0

  return (
    <>
      <ModePicker key={change.id} shots={change.shots} kind={change.kind} current={shot} onShot={onShot} />
      <TabList selectedValue={tab} className={classes.tabs} onTabSelect={(_, { value }) => onTab(value as EvidenceTab)}>
        <Tab value="visual">{shot.percent === null ? "Visual" : `Visual ${formatPercent(shot.percent)}`}</Tab>
        <Tab value="accessibility">{newIssueCount > 0 ? `Accessibility ${newIssueCount}` : "Accessibility"}</Tab>
        <Tab value="tests">{failedCount > 0 ? `Tests ${failedCount}` : "Tests"}</Tab>
      </TabList>
      {tab === "visual" && (
        <VisualTab run={run} change={change} shot={shot} review={review} onOpenChange={onOpenChange} />
      )}
      {tab === "accessibility" && (
        <AccessibilityTab change={change} review={review} activeIssueId={activeIssueId} onActiveIssue={onActiveIssue} />
      )}
      {tab === "tests" && (
        <TestsTab
          test={change.test}
          failure={change.failure}
          isOldFailure={change.failsOnMain && change.needsDecision}
        />
      )}
    </>
  )
}
