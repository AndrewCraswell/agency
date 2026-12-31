import { useState } from "react"
import type { Change, RunDetails } from "../../../../../../review/model.ts"
import { listScreenshots } from "../../../../../../review/verdicts.ts"
import { useLazyGetStoryQuery } from "../../../../../shared/api/reviewApi.ts"
import type { ItemSelection } from "../../../../../shared/components/PictureList/useItemCheckbox.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import type { Review } from "../../../useReview.ts"

export type Selection = ReturnType<typeof useSelection>

/** The stories that someone picked in the list, to decide on all of them at once. */
export function useSelection(run: RunDetails, review: Review) {
  const [ids, setIds] = useState<readonly string[]>([])
  const [load] = useLazyGetStoryQuery()
  const notify = useNotify()
  const [selected, setSelected] = useState<readonly Change[]>([])
  const changes = run.overview ? selected : run.changes

  const undecided = review.isLive
    ? listScreenshots(changes).filter((item) => item.shot.toDecide !== null && !review.verdictOfShot(item))
    : []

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
    isLoading: Boolean(run.overview) && ids.some((id) => !selected.some((story) => story.id === id)),
    describeRow(id: string): ItemSelection {
      return {
        isSelected: ids.includes(id),
        onSelect(checked) {
          setIds((before) => [...before.filter((other) => other !== id), ...(checked ? [id] : [])])

          if (!checked) {
            setSelected((before) => before.filter((item) => item.id !== id))

            return
          }

          void load({ id: run.id, storyId: id }, true).then(({ data }) => {
            if (data) {
              setSelected((before) => [...before.filter((item) => item.id !== id), data])
            } else {
              setIds((before) => before.filter((other) => other !== id))
              notify({ title: "Couldn’t select this story", intent: "error" })
            }
          })
        }
      }
    },
    changes: changes.filter(({ id }) => selectedIds.has(id)),
    /** Everything in the selected stories that has no decision yet. */
    screenshots: undecided.filter(({ change }) => selectedIds.has(change.id)),
    describe,
    clear: () => {
      setSelected([])
      setIds([])
    }
  }
}
