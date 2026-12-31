import { skipToken } from "@reduxjs/toolkit/query"
import { useParams } from "@tanstack/react-router"
import type { RunDetails, RunOverview } from "../../../review/model.ts"
import { describeError } from "../../shared/api/describeError.ts"
import { useGetRunQuery, useGetOverviewQuery, useGetStoryQuery, useGetLinesQuery } from "../../shared/api/reviewApi.ts"
import { useDrafts } from "../../shared/state/drafts.ts"
import { listEdits } from "./reviewWindow.ts"

const PROGRESS_REFRESH_MS = 3000

/** One short review fits on a single page, including its previews and any stories left out. */
function fitsPage(run: RunOverview) {
  return (
    Object.values(run.groups).reduce((a, b) => a + b, 0) <= 36 &&
    run.counts.changed <= 100 &&
    (run.notCaptured?.componentCount ?? 0) <= 36
  )
}

export function useRun(runId: string) {
  const { changeId } = useParams({ strict: false })
  const overview = useGetOverviewQuery(runId)
  const { currentData: summary } = overview
  const isBusy = summary?.outcome === "capturing" || summary?.storybook.state === "uploading"
  useGetOverviewQuery(runId, { pollingInterval: isBusy ? PROGRESS_REFRESH_MS : 0, skip: !isBusy })
  const short = summary && summary.outcome !== "capturing" && fitsPage(summary)
  const full = useGetRunQuery(short ? runId : skipToken)
  const draft = useDrafts((state) => state.drafts[runId])
  const hasStories = summary && !short && Object.values(summary.groups).some(Boolean)
  const selected = useGetStoryQuery(hasStories && changeId ? { id: runId, storyId: changeId } : skipToken)
  const missing = selected.error && describeError(selected.error).isMissing

  const first = useGetLinesQuery(
    hasStories && (!changeId || missing)
      ? { id: runId, search: { from: 0, count: 1, text: "", ...listEdits(draft) } }
      : skipToken
  )

  const firstId = first.currentData?.stories[0]?.id
  const initial = useGetStoryQuery(firstId ? { id: runId, storyId: firstId } : skipToken)
  const story = selected.currentData ?? initial.currentData

  if (!summary) {
    return { ...overview, currentData: undefined }
  }

  if (short) {
    const details = full.currentData

    return {
      ...full,
      currentData:
        details && details.storybook.state === "uploading" ? { ...details, storybook: summary.storybook } : details
    }
  }

  const fallback = firstId ? initial : first
  const status = changeId && !missing ? selected : fallback

  const currentData: RunDetails | undefined =
    hasStories && !story
      ? undefined
      : {
          ...summary,
          overview: summary,
          changes: story ? [story] : [],
          preview: [],
          isFirst: summary.firstComponentCount !== null,
          notCaptured: null
        }

  return { currentData, error: status.error, isFetching: status.isFetching, refetch: status.refetch }
}
