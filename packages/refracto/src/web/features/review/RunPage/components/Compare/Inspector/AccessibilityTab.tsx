import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, Body1 } from "@fluentui/react-components"
import { Checkmark48Regular, EyeOff20Regular } from "@fluentui/react-icons"
import type { Change } from "../../../../../../../review/model.ts"
import { Placeholder } from "../../../../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import type { Review } from "../../../../useReview.ts"
import { useAccessibilityTabStyles } from "./AccessibilityTab.styles.ts"
import { useInspectorStyles } from "./Inspector.styles.ts"
import { NewIssueCard } from "./NewIssueCard.tsx"

export interface AccessibilityTabProps {
  change: Change
  review: Review
  activeIssueId: string | null
  onActiveIssue: (id: string) => void
}

/** New issues first. Those that were there before are one click away, because they don't block anything. */
export function AccessibilityTab({ change, review, activeIssueId, onActiveIssue }: AccessibilityTabProps) {
  const { panel, accordion } = useInspectorStyles()
  const classes = useAccessibilityTabStyles()
  const open = review.newIssuesOf(change)
  const ignored = change.issues.filter((issue) => issue.isNew && !open.includes(issue))
  const known = change.issues.filter(({ isNew }) => !isNew)

  return (
    <div className={panel}>
      {change.issues.length === 0 && (
        <Placeholder isSmall icon={<Checkmark48Regular />} title="No issues found">
          Checked with axe-core in every mode.
        </Placeholder>
      )}
      {open.map((issue) => (
        <NewIssueCard
          key={issue.id}
          issue={issue}
          isActive={issue.id === activeIssueId}
          onSelect={() => onActiveIssue(issue.id)}
          onIgnore={
            review.isLive && issue.canAccept ? (reason) => review.ignoreIssue(change, issue, reason) : undefined
          }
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
