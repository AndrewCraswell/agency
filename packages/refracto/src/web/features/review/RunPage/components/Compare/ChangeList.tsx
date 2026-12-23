import type { Change } from "../../../../../../review/model.ts"
import { PictureList } from "../../../../../shared/components/PictureList/PictureList.tsx"
import { StatusIcon, type Status } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { capitalize } from "../../../../../shared/format.ts"
import { describeFlag, leadShot } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"
import { useChangeListStyles } from "./ChangeList.styles.ts"

export interface ChangeListProps {
  review: Review
  current: Change
  onOpen: (change: Change) => void
}

/** Every change in the run, in the order that people review them. */
export function ChangeList({ review, current, onOpen }: ChangeListProps) {
  const classes = useChangeListStyles()

  return (
    <PictureList
      label="Changes"
      searchLabel="Find a change"
      groups={review.groups.map(({ id, label, changes }) => ({
        id,
        label,
        items: changes.map((change) => {
          const shot = leadShot(change)
          const status = findStatus(change, review)
          const verdict = review.verdictOf(change)

          return {
            id: change.id,
            picture: shot?.after ?? shot?.before ?? null,
            kind: change.kind,
            title: change.title,
            subtitle: change.subtitle,
            isCurrent: change.id === current.id,
            status: (
              <span className={classes.status}>
                {status && (
                  <StatusIcon
                    status={status}
                    aria-label={verdict ? capitalize(verdict) : describeFlag(change)?.label}
                  />
                )}
              </span>
            ),
            onOpen: () => onOpen(change)
          }
        })
      }))}
    />
  )
}

function findStatus(change: Change, review: Review): Status | null {
  const verdict = review.verdictOf(change)

  if (verdict) {
    return verdict === "approved" ? "passed" : "failed"
  }

  const block = review.findBlock(change)

  if (!block) {
    return null
  }

  return block.tab === "tests" ? "failed" : "warning"
}
