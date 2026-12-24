import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, Body1 } from "@fluentui/react-components"
import { Checkmark48Regular, EyeOff20Regular } from "@fluentui/react-icons"
import { partition } from "es-toolkit"
import type { Issue } from "../../../../../../../review/model.ts"
import type { Screenshot } from "../../../../../../../review/verdicts.ts"
import { Placeholder } from "../../../../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { useAccessibilityTabStyles } from "./AccessibilityTab.styles.ts"
import { useInspectorStyles } from "./Inspector.styles.ts"
import { NewIssueCard } from "./NewIssueCard.tsx"

export interface AccessibilityTabProps {
  current: Screenshot
  /** Those that nobody ignores. */
  newIssues: readonly Issue[]
  activeIssueId: string | null
  onActiveIssue: (id: string) => void
  /** Left out when this person can't decide. */
  onIgnore?: (issue: Issue, reason: string) => void
}

/** What the check found in this mode, new issues first. Those from before are one click away, because they block nothing. */
export function AccessibilityTab(props: AccessibilityTabProps) {
  const { current, newIssues, activeIssueId, onActiveIssue, onIgnore } = props
  const { panel, accordion } = useInspectorStyles()
  const classes = useAccessibilityTabStyles()
  const issues = current.change.issues.filter(({ states }) => states[current.shot.id])
  const [known, others] = partition(issues, ({ states }) => states[current.shot.id] === "known")
  const ignored = others.filter((issue) => !newIssues.includes(issue))

  return (
    <div className={panel}>
      {issues.length === 0 && (
        <Placeholder isSmall icon={<Checkmark48Regular />} title="No issues found">
          Checked with axe-core.
        </Placeholder>
      )}
      {newIssues.map((issue) => (
        <NewIssueCard
          key={issue.id}
          issue={issue}
          isActive={issue.id === activeIssueId}
          onSelect={() => onActiveIssue(issue.id)}
          onIgnore={onIgnore && issue.canAccept ? (reason) => onIgnore(issue, reason) : undefined}
        />
      ))}
      {ignored.map(({ id, title }) => (
        <div key={id} className={classes.ignored}>
          <EyeOff20Regular className={classes.icon} />
          <Body1>{title}</Body1>
          <Quiet isSmall className={classes.end}>
            Ignored
          </Quiet>
        </div>
      ))}
      {known.length > 0 && (
        <Accordion collapsible className={accordion}>
          <AccordionItem value="known">
            <AccordionHeader>Already on main</AccordionHeader>
            <AccordionPanel className={classes.known}>
              {known.map(({ id, title, level, standard }) => (
                <div key={id} className={classes.knownIssue}>
                  <Body1>{title}</Body1>
                  <Quiet isSmall>
                    {level}, {standard}
                  </Quiet>
                </div>
              ))}
            </AccordionPanel>
          </AccordionItem>
        </Accordion>
      )}
    </div>
  )
}
