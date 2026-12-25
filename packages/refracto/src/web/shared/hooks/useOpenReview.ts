import { useNavigate } from "@tanstack/react-router"
import type { RunSummary } from "../../../review/model.ts"
import { EMPTY_DRAFT, useDrafts } from "../state/drafts.ts"
import { countWithDraft, isWaiting } from "../state/review.ts"

/** Says how far a review is, and opens it at the next screenshot to decide on. */
export function useOpenReview(run: RunSummary) {
  const navigate = useNavigate()
  const draft = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const { changed, open } = countWithDraft(run, draft)

  return {
    changed,
    decided: changed - open,
    waiting: run.preview.filter((change) => isWaiting(change, draft)),
    openRun: () => navigate({ to: "/runs/$runId", params: { runId: run.id } })
  }
}
