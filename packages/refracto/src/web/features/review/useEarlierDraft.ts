import { skipToken } from "@reduxjs/toolkit/query"
import { useEffect, useState } from "react"
import type { RunDetails } from "../../../review/model.ts"
import { countScreenshots } from "../../../review/verdicts.ts"
import { describeError } from "../../shared/api/describeError.ts"
import { useGetOverviewQuery, useLazyGetStoryQuery, useGetRunsQuery } from "../../shared/api/reviewApi.ts"
import { useNotify } from "../../shared/hooks/useNotify.tsx"
import { useDrafts, EMPTY_DRAFT } from "../../shared/state/drafts.ts"
import { moveDraft } from "../../shared/state/moveDraft.ts"
import { recordEdits, totals } from "./reviewWindow.ts"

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

  const notify = useNotify()
  const [failed, setFailed] = useState("")
  const [load] = useLazyGetStoryQuery()

  const { currentData: replaced, isFetching } = useGetOverviewQuery(earlier?.id ?? skipToken, {
    // Another run can have replaced it since it was read.
    refetchOnMountOrArgChange: true
  })

  // A run of a few named stories is newer, too, but isn't in the list and replaces nothing.
  const isReplacement = !isFetching && replaced !== undefined && replaced.replacedBy === run?.id
  const draft = isReplacement ? drafts[replaced.id] : undefined

  const target = run?.id
  const overview = run?.overview
  const short = overview ? undefined : run
  useEffect(() => {
    if (!target || !replaced || !draft || failed === target) {
      return
    }

    let stopped = false

    async function story(id: string, storyId: string) {
      const result = await load({ id, storyId }, true)

      if (result.error && !describeError(result.error).isMissing) {
        throw result.error
      }

      return result.data ? [result.data] : []
    }

    const previous = replaced.id
    const saved = draft
    const id = target

    async function bring() {
      const ids = new Set([...Object.keys(saved.verdicts), ...Object.keys(saved.acceptedIssues)])
      let next = moveDraft(saved, { changes: [] }, { changes: [] }, useDrafts.getState().drafts[id] ?? EMPTY_DRAFT)

      for (const storyId of ids) {
        if (stopped) {
          return
        }

        const [before, after] = await Promise.all([story(previous, storyId), story(id, storyId)])
        next = moveDraft(saved, { changes: before }, { changes: after }, next)

        if (overview) {
          next = recordEdits(next, after)
        }
      }

      if (stopped) {
        return
      }

      const counts = overview ? totals(overview, next).counts : countScreenshots(short?.changes ?? [], next)
      update(id, () => ({ ...next, counts }))
      discard(previous)

      if (saved.approvedVersion) {
        notify({ title: "Check the new run before approving all again", intent: "info" })
      }
    }

    void bring().catch(() => {
      if (!stopped) {
        setFailed(id)
        notify({ title: "Couldn’t load your earlier decisions", intent: "error" })
      }
    })

    return () => {
      stopped = true
    }
  }, [target, overview, short, replaced, draft, update, discard, load, failed, notify])

  const isListing = hasOthers && !runs && !hasNoList
  const isMoving = failed !== target && earlier !== undefined && (isFetching || isReplacement)

  return isWaiting && (isListing || isMoving)
}
