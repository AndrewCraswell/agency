import type { RunSummary } from "../../../review/model.ts"
import { isWaiting } from "../../../review/storyGroups.ts"
import { EMPTY_DRAFT, useDrafts } from "../state/drafts.ts"
import { countWithDraft } from "../state/review.ts"
import { usePageLink } from "./usePageLink.ts"

/** Says how far a review is, and leads to it, at the next screenshot to decide on. */
export function useOpenReview(run: RunSummary) {
  const draft = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const { changed, open } = countWithDraft(run, draft)

  return {
    changed,
    decided: changed - open,
    waiting: run.preview.filter((change) => isWaiting(change, draft)),
    link: usePageLink({ to: "/runs/$runId", params: { runId: run.id } })
  }
}
