import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, Divider, tokens } from "@fluentui/react-components"
import { Checkmark24Regular } from "@fluentui/react-icons"
import { partition } from "es-toolkit"
import type { Issue, RunDetails } from "../../../../../../../review/model.ts"
import type { Screenshot } from "../../../../../../../review/verdicts.ts"
import { levels } from "../../../../../../shared/components/IssueLevel/levels.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { useAccessibilityTabStyles } from "./AccessibilityTab.styles.ts"
import { EmptyTab } from "./EmptyTab.tsx"
import { useInspectorStyles } from "./Inspector.styles.ts"
import { listPassedChecks } from "./listPassedChecks.ts"
import { NewIssueCard } from "./NewIssueCard.tsx"
import { PassedChecks } from "./PassedChecks.tsx"
import { RuleRow } from "./RuleRow.tsx"
import { TallyStrip } from "./TallyStrip.tsx"
import { UncheckedShot } from "./UncheckedShot.tsx"

export interface AccessibilityTabProps {
  current: Screenshot
  rules: RunDetails["rules"]
  /** Those that nobody ignores. */
  newIssues: readonly Issue[]
  activeIssueId: string | null
  /** Why this person ignored an issue, or null when that was before this review. */
  reasonOf: (issue: Issue) => string | null
  onActiveIssue: (id: string) => void
  /** Left out when this person can't decide. */
  onIgnore?: (issue: Issue, reason: string) => void
}

const LEVELS = ["Critical", "Serious", "Moderate"] as const

/** What the check found in this mode. Only new issues are open, because the rest blocks nothing. */
export function AccessibilityTab(props: AccessibilityTabProps) {
  const { current, rules, newIssues, activeIssueId, reasonOf, onActiveIssue, onIgnore } = props
  const { change, shot } = current
  const { panel } = useInspectorStyles()
  const classes = useAccessibilityTabStyles()

  if (shot.isRemoved || shot.hasFailed || shot.checkOffBy) {
    return (
      <div className={panel}>
        <UncheckedShot shot={shot} />
      </div>
    )
  }

  const issues = change.issues.filter(({ states }) => states[shot.id])
  const [known, others] = partition(issues, ({ states }) => states[shot.id] === "known")
  const ignored = others.filter((issue) => !newIssues.includes(issue))
  const checks = listPassedChecks(rules, shot.passedRules)

  if (issues.length === 0 && !checks) {
    return (
      <div className={panel}>
        <EmptyTab icon={<Checkmark24Regular />} title="No issues found" />
      </div>
    )
  }

  const sections = [
    { id: "ignored", label: "Ignored", issues: ignored, noteOf: reasonOf },
    { id: "known", label: "Already on main", issues: known, noteOf: () => null }
  ].filter((section) => section.issues.length > 0)
  const isAllPassed = issues.length === 0
  const hasChecks = checks !== null && checks.length > 0

  return (
    <div className={panel}>
      <TallyStrip
        tallies={[
          ...LEVELS.map((level) => ({
            label: level,
            value: `${others.filter((issue) => issue.level === level).length}`,
            color: levels[level].color
          })),
          ...(checks
            ? [{ label: "Passed", value: `${checks.length}`, color: tokens.colorStatusSuccessForeground1 }]
            : [])
        ]}
      />
      {newIssues.map((issue) => (
        <NewIssueCard
          key={issue.id}
          issue={issue}
          isActive={issue.id === activeIssueId}
          onSelect={() => onActiveIssue(issue.id)}
          onIgnore={onIgnore && issue.canAccept ? (reason) => onIgnore(issue, reason) : undefined}
        />
      ))}
      {isAllPassed && hasChecks && (
        <div>
          <Divider />
          <PassedChecks checks={checks} />
        </div>
      )}
      {!isAllPassed && (sections.length > 0 || hasChecks) && (
        <Accordion multiple collapsible>
          {sections.map(({ id, label, issues: listed, noteOf }) => (
            <AccordionItem key={id} value={id}>
              <Divider />
              <AccordionHeader className={classes.header}>
                <span className={classes.label}>
                  {label} <Quiet>{listed.length}</Quiet>
                </span>
              </AccordionHeader>
              <AccordionPanel className={classes.content}>
                <ul className={classes.list}>
                  {listed.map((issue) => (
                    <RuleRow key={issue.id} {...issue} icon={levels[issue.level].icon} note={noteOf(issue)} />
                  ))}
                </ul>
              </AccordionPanel>
            </AccordionItem>
          ))}
          {hasChecks && (
            <AccordionItem value="passed">
              <Divider />
              <AccordionHeader className={classes.header}>Passed</AccordionHeader>
              <AccordionPanel className={classes.content}>
                <PassedChecks checks={checks} />
              </AccordionPanel>
            </AccordionItem>
          )}
        </Accordion>
      )}
    </div>
  )
}
