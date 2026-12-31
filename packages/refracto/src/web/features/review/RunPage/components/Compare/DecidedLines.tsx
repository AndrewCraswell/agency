import { Button } from "@fluentui/react-components"
import { ChevronRight20Regular } from "@fluentui/react-icons"
import type { Change, Verdict } from "../../../../../../review/model.ts"
import { StatusIcon } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { formatNumber } from "../../../../../shared/format.ts"
import { useDecidedList } from "../../../useDecidedList.ts"
import type { Review } from "../../../useReview.ts"
import { useDecidedLinesStyles } from "./DecidedLines.styles.ts"

export interface DecidedLinesProps {
  changes: readonly Change[]
  totals?: Record<Verdict, number>
  review: Review
}

const VERDICTS: readonly Verdict[] = ["rejected", "approved"]

/** How many changes got each decision. Each line opens the list of them. */
export function DecidedLines({ changes, review, totals }: DecidedLinesProps) {
  const classes = useDecidedLinesStyles()
  const [, setDecidedList] = useDecidedList()

  return VERDICTS.map((verdict) => {
    const count = totals?.[verdict] ?? changes.filter((change) => review.verdictOf(change) === verdict).length

    return (
      count > 0 && (
        <Button
          key={verdict}
          appearance="subtle"
          icon={<ChevronRight20Regular />}
          iconPosition="after"
          className={classes.line}
          onClick={() => setDecidedList(verdict)}
        >
          <span className={classes.words}>
            <StatusIcon status={verdict === "approved" ? "passed" : "failed"} />
            {formatNumber(count)} {verdict}
          </span>
        </Button>
      )
    )
  })
}
