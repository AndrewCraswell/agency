import { Badge, type BadgeProps } from "@fluentui/react-components"
import type { RunOutcome } from "../../../../review/model.ts"
import { useOutcomeBadgeStyles } from "./OutcomeBadge.styles.ts"

export interface OutcomeBadgeProps {
  outcome: RunOutcome
}

const LOOKS: Record<RunOutcome, { label: string; color: BadgeProps["color"] }> = {
  capturing: { label: "Capturing", color: "informative" },
  review: { label: "Needs review", color: "brand" },
  replaced: { label: "Replaced", color: "informative" },
  unchanged: { label: "No changes", color: "success" },
  rejected: { label: "Changes requested", color: "danger" },
  approved: { label: "Approved", color: "success" },
  failed: { label: "Couldn’t finish", color: "warning" }
}

export function OutcomeBadge({ outcome }: OutcomeBadgeProps) {
  const classes = useOutcomeBadgeStyles()
  const { label, color } = LOOKS[outcome]

  return (
    <Badge appearance="tint" size="large" color={color} className={classes.badge}>
      {label}
    </Badge>
  )
}
