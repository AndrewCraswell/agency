import { isOutdated } from "../../../../../../review/isOutdated.ts"
import { leadShot } from "../../../../../../review/leadShot.ts"
import type { Change, RunDetails } from "../../../../../../review/model.ts"
import {
  PictureList,
  type PictureListEntry,
  type PictureListGroup
} from "../../../../../shared/components/PictureList/PictureList.tsx"
import { StatusIcon, type Status } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { capitalize } from "../../../../../shared/format.ts"
import { statusOfBlock } from "../../../../../shared/state/review.ts"
import { MOST_SINGLE_CHANGES } from "../../../changeGroups.ts"
import type { Review, ReviewGroup } from "../../../useReview.ts"
import { NotCapturedStories } from "../NotCapturedStories.tsx"
import { useChangeListStyles } from "./ChangeList.styles.ts"
import { ChangeListFooter } from "./ChangeListFooter.tsx"
import { DecidedLines } from "./DecidedLines.tsx"
import { ReviewLines } from "./ReviewLines.tsx"
import type { CompareActions } from "./useCompareActions.ts"
import type { Selection } from "./useSelection.ts"

export interface ChangeListProps {
  run: RunDetails
  review: Review
  current: Change
  selection: Selection
  actions: CompareActions
}

/** With more changes than this, those that have a decision become one line. */
const MOST_LISTED_CHANGES = 36

/** Every change in the run, in the order that people review them. */
export function ChangeList({ run, review, current, selection, actions }: ChangeListProps) {
  const classes = useChangeListStyles()
  // Where only flaky stories changed, nobody has to decide, but people can still select some of them.
  const showsFooter = (run.counts.changed > 0 && !isOutdated(run)) || selection.changes.length > 0

  function describeChange(change: Change): PictureListEntry {
    const shot = leadShot(change)
    const status = describeStatus(change, review)

    return {
      id: change.id,
      picture: shot?.after ?? shot?.before ?? null,
      kind: change.kind,
      title: change.title,
      subtitle: change.subtitle,
      isCurrent: change.id === current.id,
      status: status && (
        <span className={classes.status}>
          <StatusIcon status={status.status} aria-label={status.label} />
        </span>
      ),
      selection: selection.describe(change),
      address: actions.addressOf(change)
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

  const footer = showsFooter && <ChangeListFooter run={run} review={review} selection={selection} actions={actions} />

  if (run.overview) {
    return (
      <ReviewLines
        run={run}
        review={review}
        current={current}
        selection={selection}
        actions={actions}
        footer={footer}
      />
    )
  }

  return (
    <PictureList
      label="Changes"
      searchLabel="Find a change"
      mostSingleItems={MOST_SINGLE_CHANGES}
      groups={review.groups.map(describeGroup)}
      end={run.notCaptured && <NotCapturedStories notCaptured={run.notCaptured} />}
      footer={footer}
    />
  )
}

/** What was decided about a story, or what holds it up. Most stories have nothing to say yet. */
function describeStatus(change: Change, review: Review): { status: Status; label: string } | null {
  const verdict = review.verdictOf(change)

  if (verdict) {
    return { status: verdict === "approved" ? "passed" : "failed", label: capitalize(verdict) }
  }

  const block = review.findStoryBlock(change)

  return block && { status: statusOfBlock(block), label: block.label }
}
