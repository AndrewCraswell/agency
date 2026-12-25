import { useState } from "react"
import type { Change, RunDetails } from "../../../../../../review/model.ts"
import type { ItemSelection } from "../../../../../shared/components/PictureList/useItemCheckbox.ts"
import type { Review } from "../../../useReview.ts"

export type Selection = ReturnType<typeof useSelection>

/** The stories that someone picked in the list, to decide on all of them at once. */
export function useSelection(run: RunDetails, review: Review) {
  const [ids, setIds] = useState<readonly string[]>([])
  const undecided = review.isLive ? review.undecided : []
  const undecidedIds = new Set(undecided.map(({ change }) => change.id))
  // A story leaves the selection once each of its screenshots has a decision.
  const selectedIds = new Set(ids.filter((id) => undecidedIds.has(id)))

  function describe({ id }: Change): ItemSelection | undefined {
    return undecidedIds.has(id)
      ? {
          isSelected: selectedIds.has(id),
          onSelect: (isSelected) =>
            setIds((before) => [...before.filter((other) => other !== id), ...(isSelected ? [id] : [])])
        }
      : undefined
  }

  return {
    changes: run.changes.filter(({ id }) => selectedIds.has(id)),
    /** Everything in the selected stories that has no decision yet. */
    screenshots: undecided.filter(({ change }) => selectedIds.has(change.id)),
    describe,
    clear: () => setIds([])
  }
}
