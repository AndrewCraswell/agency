import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import {
  PictureList,
  type PictureListEntry,
  type PictureListGroup
} from "../../../../../shared/components/PictureList/PictureList.tsx"
import { StatusIcon, type Status } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { capitalize } from "../../../../../shared/format.ts"
import { describeModes } from "../../../../../shared/modes.ts"
import { describeFlag, leadShot, statusOfBlock } from "../../../../../shared/state/review.ts"
import { MOST_SINGLE_CHANGES } from "../../../changeGroups.ts"
import type { Review, ReviewGroup } from "../../../useReview.ts"
import { useChangeListStyles } from "./ChangeList.styles.ts"
import { DecidedLines } from "./DecidedLines.tsx"

export interface ChangeListProps {
  run: RunDetails
  review: Review
  current: Change
  onOpen: (change: Change) => void
}

/** With more changes than this, those that have a decision become one line. */
const MOST_LISTED_CHANGES = 36

/** Every change in the run, in the order that people review them. */
export function ChangeList({ run, review, current, onOpen }: ChangeListProps) {
  const classes = useChangeListStyles()

  function describeChange(change: Change): PictureListEntry {
    const shot = leadShot(change)
    const status = findStatus(change, review)
    const verdict = review.verdictOf(change)

    return {
      id: change.id,
      picture: shot?.after ?? shot?.before ?? null,
      kind: change.kind,
      title: change.title,
      subtitle: change.subtitle,
      note: describeModes(change),
      isCurrent: change.id === current.id,
      status: status && (
        <span className={classes.status}>
          <StatusIcon status={status} aria-label={describeStatus(change, verdict, review)} />
        </span>
      ),
      onOpen: () => onOpen(change)
    }
  }

  function describeGroup({ id, label, changes }: ReviewGroup): PictureListGroup {
    const isSummary = id === "done" && run.changes.length > MOST_LISTED_CHANGES

    return {
      id,
      label,
      items: changes.map(describeChange),
      summary: isSummary && <DecidedLines changes={changes} review={review} />
    }
  }

  return (
    <PictureList
      label="Changes"
      searchLabel="Find a change"
      mostSingleItems={MOST_SINGLE_CHANGES}
      groups={review.groups.map(describeGroup)}
    />
  )
}

function findStatus(change: Change, review: Review): Status | null {
  const verdict = review.verdictOf(change)

  if (verdict) {
    return verdict === "approved" ? "passed" : "failed"
  }

  const block = review.isSetAside(change) ? null : review.findBlock(change)

  return block && statusOfBlock(block)
}

function describeStatus(change: Change, verdict: Verdict | null, review: Review): string | undefined {
  return verdict ? capitalize(verdict) : (review.findBlock(change)?.label ?? describeFlag(change)?.label)
}
