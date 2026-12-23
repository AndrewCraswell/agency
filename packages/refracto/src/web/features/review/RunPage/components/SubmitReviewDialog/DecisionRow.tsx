import { Body1Strong } from "@fluentui/react-components"
import type { Change } from "../../../../../../review/model.ts"
import { StatusIcon, type Status } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { Thumbnail } from "../../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { formatNumber } from "../../../../../shared/format.ts"
import { leadShot } from "../../../../../shared/state/review.ts"
import { useSubmitReviewDialogStyles } from "./SubmitReviewDialog.styles.ts"

export interface DecisionRowProps {
  label: string
  status: Status
  changes: readonly Change[]
}

const MOST_PICTURES = 5

/** How many changes got one decision, with the first few of them. */
export function DecisionRow({ label, status, changes }: DecisionRowProps) {
  const classes = useSubmitReviewDialogStyles()

  if (changes.length === 0) {
    return null
  }

  return (
    <div className={classes.row}>
      <StatusIcon status={status} />
      <Body1Strong className={classes.count}>
        {formatNumber(changes.length)} {label}
      </Body1Strong>
      <span className={classes.pictures}>
        {changes.slice(0, MOST_PICTURES).map((change) => {
          const shot = leadShot(change)

          return (
            <Thumbnail
              key={change.id}
              picture={shot?.after ?? shot?.before ?? null}
              kind={change.kind}
              width={60}
              height={44}
            />
          )
        })}
      </span>
    </div>
  )
}
