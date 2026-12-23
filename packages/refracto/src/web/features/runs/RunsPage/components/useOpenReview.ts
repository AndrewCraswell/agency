import { useNavigate } from "@tanstack/react-router"
import type { RunSummary } from "../../../../../review/model.ts"
import { EMPTY_DRAFT, useDrafts } from "../../../../shared/state/drafts.ts"
import { countWithDraft, isWaiting, needsAttention } from "../../../../shared/state/review.ts"

/** Says how far a review is, and opens it at the next change to decide on. */
export function useOpenReview(run: RunSummary) {
  const navigate = useNavigate()
  const draft = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const waiting = run.preview.filter((change) => isWaiting(change, draft))
  const next = waiting.find(needsAttention) ?? waiting[0]
  const params = { runId: run.id }

  return {
    counts: countWithDraft(run, draft),
    waiting,
    openRun: () => navigate({ to: "/runs/$runId", params }),
    openNext: () =>
      next
        ? navigate({ to: "/runs/$runId/$changeId", params: { ...params, changeId: next.id } })
        : navigate({ to: "/runs/$runId", params })
  }
}
