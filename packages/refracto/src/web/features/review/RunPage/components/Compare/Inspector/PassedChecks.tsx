import { plural } from "../../../../../../../plural.ts"
import { StatusIcon } from "../../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { useAccessibilityTabStyles } from "./AccessibilityTab.styles.ts"
import type { PassedCheck } from "./listPassedChecks.ts"
import { RuleRow } from "./RuleRow.tsx"

export interface PassedChecksProps {
  checks: readonly PassedCheck[]
}

export function PassedChecks({ checks }: PassedChecksProps) {
  const classes = useAccessibilityTabStyles()

  return (
    <ul aria-label="Passed" className={classes.list}>
      {checks.map(({ rule, title, standard, elementCount }) => (
        <RuleRow
          key={rule}
          icon={<StatusIcon status="passed" aria-label="Passed" />}
          title={title}
          rule={rule}
          standard={standard}
          note={plural(elementCount, "element")}
        />
      ))}
    </ul>
  )
}
