import { Body1, Subtitle2 } from "@fluentui/react-components"
import type { Change } from "../../../../../../review/model.ts"
import { StatusIcon } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { formatNumber } from "../../../../../shared/format.ts"
import { describeFlag, isOpenIssue, type Flag } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"
import { useCardStatusStyles } from "./CardStatus.styles.ts"

export interface CardStatusProps {
  change: Change
  review: Review
}

/** What to know about a change before opening it, or what was decided. */
export function CardStatus({ change, review }: CardStatusProps) {
  const classes = useCardStatusStyles()
  const verdict = review.verdictOf(change)
  const block = review.findBlock(change)
  const hasIssues = change.issues.some(isOpenIssue)
  // Once someone accepts every new issue, the card stops pointing at them.
  const ownFlag = hasIssues && !block ? null : describeFlag(change)
  const flag: Flag | null = block?.tab === "comments" ? { status: "comment", label: "Comment to resolve" } : ownFlag

  if (verdict) {
    return (
      <span className={classes.icon}>
        <StatusIcon
          status={verdict === "approved" ? "passed" : "failed"}
          aria-label={verdict === "approved" ? "Approved" : "Rejected"}
        />
      </span>
    )
  }

  if (change.spread) {
    return <Subtitle2 className={classes.count}>{formatNumber(change.size)}</Subtitle2>
  }

  return (
    flag && (
      <span className={classes.flag}>
        <span className={classes.icon}>
          <StatusIcon status={flag.status} />
        </span>
        <Body1>{flag.label}</Body1>
      </span>
    )
  )
}
