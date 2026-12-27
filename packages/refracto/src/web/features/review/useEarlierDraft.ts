import { skipToken } from "@reduxjs/toolkit/query"
import { useEffect } from "react"
import type { RunDetails } from "../../../review/model.ts"
import { useGetRunQuery, useGetRunsQuery } from "../../shared/api/reviewApi.ts"
import { useDrafts } from "../../shared/state/drafts.ts"
import { moveDraft } from "../../shared/state/moveDraft.ts"

/**
 * Brings along what this person decided in a run that this one replaced, and hasn't sent yet. Returns whether that is
 * still going on, because the page opens at the first screenshot without a decision.
 */
export function useEarlierDraft(run: RunDetails | undefined): boolean {
  const drafts = useDrafts((store) => store.drafts)
  const update = useDrafts((store) => store.update)
  const discard = useDrafts((store) => store.discard)
  const { data: runs, isError: hasNoList } = useGetRunsQuery()

  const isWaiting = run?.outcome === "review"
  const hasOthers = Object.keys(drafts).some((id) => id !== run?.id)

  // The list can know sooner than the run itself that a newer one replaced it. Then the decisions belong there.
  const isNewest = isWaiting && !runs?.some(({ id, outcome }) => id === run.id && outcome === "replaced")

  const earlier = isNewest
    ? runs?.find(
        ({ id, branch, outcome }) => id !== run.id && outcome === "replaced" && branch === run.branch && drafts[id]
      )
    : undefined

  const { currentData: replaced, isFetching } = useGetRunQuery(earlier?.id ?? skipToken, {
    // Another run can have replaced it since it was read.
    refetchOnMountOrArgChange: true
  })

  // A run of a few named stories is newer, too, but isn't in the list and replaces nothing.
  const isReplacement = !isFetching && replaced !== undefined && replaced.replacedBy === run?.id
  const draft = isReplacement ? drafts[replaced.id] : undefined

  useEffect(() => {
    if (run && replaced && draft) {
      update(run.id, (own) => moveDraft(draft, replaced, run, own))
      discard(replaced.id)
    }
  }, [run, replaced, draft, update, discard])

  const isListing = hasOthers && !runs && !hasNoList
  const isMoving = earlier !== undefined && (isFetching || isReplacement)

  return isWaiting && (isListing || isMoving)
}
