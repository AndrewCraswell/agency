import { Badge, Spinner, type BadgeProps } from "@fluentui/react-components"
import type { RunOutcome } from "../../../../review/model.ts"
import { useOutcomeBadgeStyles } from "./OutcomeBadge.styles.ts"

export interface OutcomeBadgeProps {
  outcome: RunOutcome
  /** For a place that shows next to the badge that a run is going. */
  hasSpinner?: boolean
}

/** Only what someone decided, or has to look at, has a color. */
const LOOKS: Record<RunOutcome, { label: string; color: BadgeProps["color"] }> = {
  capturing: { label: "Capturing", color: "informative" },
  review: { label: "Needs review", color: "brand" },
  replaced: { label: "Replaced", color: "informative" },
  closed: { label: "Closed", color: "informative" },
  unchanged: { label: "No changes", color: "informative" },
  rejected: { label: "Changes requested", color: "danger" },
  approved: { label: "Approved", color: "success" },
  failed: { label: "Couldn’t finish", color: "warning" }
}

export function OutcomeBadge({ outcome, hasSpinner = true }: OutcomeBadgeProps) {
  const classes = useOutcomeBadgeStyles()
  const { label, color } = LOOKS[outcome]

  return (
    <Badge
      appearance="tint"
      size="large"
      color={color}
      icon={outcome === "capturing" && hasSpinner ? <Spinner size="extra-tiny" aria-hidden /> : undefined}
      className={classes.badge}
    >
      {label}
    </Badge>
  )
}
