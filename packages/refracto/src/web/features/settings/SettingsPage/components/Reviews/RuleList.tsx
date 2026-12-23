import { Button, Card, Subtitle2 } from "@fluentui/react-components"
import { useId, useState } from "react"
import type { ReviewRule } from "../../../../../../review/model.ts"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { useRuleListStyles } from "./RuleList.styles.ts"
import { RuleRow } from "./RuleRow.tsx"

export interface RuleListProps {
  title: string
  rules: readonly ReviewRule[]
  /** The rule that just moved here from the other list. */
  movedId: string | null
  onMove: (ruleId: string) => void
  onEdit: (rule: ReviewRule) => void
}

const MOST_SHOWN = 5

export function RuleList({ title, rules, movedId, onMove, onEdit }: RuleListProps) {
  const classes = useRuleListStyles()
  const id = useId()
  const [showsAll, setShowsAll] = useState(false)
  // A button that shows one more rule takes as much space as the rule.
  const isCut = !showsAll && rules.length > MOST_SHOWN + 1
  const shown = isCut ? rules.filter((rule, index) => index < MOST_SHOWN || rule.id === movedId) : rules

  return (
    <Card className={classes.card}>
      <Subtitle2 as="h3" id={id} className={classes.title}>
        {title}
      </Subtitle2>
      {rules.length === 0 ? (
        <Quiet className={classes.empty}>Nobody yet</Quiet>
      ) : (
        <ul aria-labelledby={id} className={classes.list}>
          {shown.map((rule) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              hasFocus={rule.id === movedId}
              onMove={() => onMove(rule.id)}
              onEdit={() => onEdit(rule)}
            />
          ))}
        </ul>
      )}
      {isCut && (
        <Button size="small" appearance="subtle" className={classes.more} onClick={() => setShowsAll(true)}>
          Show {rules.length - shown.length} more
        </Button>
      )}
    </Card>
  )
}
