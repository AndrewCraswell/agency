import { useNavigate } from "@tanstack/react-router"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useSetting } from "../../../../../shared/hooks/useSetting.ts"
import { hasRemovedMode } from "../../../../../shared/state/review.ts"
import type { CommentsPanel } from "../../../useCommentsPanel.ts"
import type { Review } from "../../../useReview.ts"

export interface CompareActionsOptions {
  run: RunDetails
  change: Change
  review: Review
  comments: CommentsPanel
  /** A picture didn't load, so nobody can approve what it shows. */
  isBroken: boolean
  /** Called when nothing is left to decide. */
  onFinished: () => void
}

/** Decides on the change that is open, and moves through the run. */
export function useCompareActions({ run, change, review, comments, isBroken, onFinished }: CompareActionsOptions) {
  const navigate = useNavigate()
  const notify = useNotify()
  const [advances] = useSetting("advances")
  const { ordered } = review
  const position = ordered.findIndex(({ id }) => id === change.id)
  const name = `${change.title} ${change.subtitle}`
  // The last story of a review can be marked by mistake, so taking the mark away works after the review too.
  const canBeFlaky =
    run.unit === "story" &&
    (change.flaky !== null ||
      (review.isLive && change.needsDecision && change.status === "changed" && review.verdictOf(change) === null))

  const open = ({ id: changeId }: Change) =>
    navigate({ to: "/runs/$runId/$changeId", params: { runId: run.id, changeId }, search: comments.search })

  function move(step: number) {
    void open(ordered[(position + step + ordered.length) % ordered.length] ?? change)
  }

  /** Goes on to the next change that needs a decision, or to the last step when there is none. */
  function advance(title: string, undo: () => void, body?: string) {
    const waiting = ordered.filter((other) => other.id !== change.id && review.isWaiting(other))
    const [first] = waiting

    if (!first) {
      onFinished()
      return
    }

    notify({
      title,
      body,
      onUndo() {
        undo()
        void open(change)
      }
    })

    if (advances) {
      void open(ordered.slice(position + 1).find((other) => waiting.includes(other)) ?? first)
    }
  }

  function decide(verdict: Verdict) {
    const isBlocked = verdict === "approved" && (isBroken || review.findBlock(change) !== null)

    if (review.isLive && !review.isSetAside(change) && !isBlocked) {
      const undo = review.decide([change], verdict)
      advance(`${verdict === "approved" ? "Approved" : "Rejected"} ${name}`, undo)
    }
  }

  async function toggleFlaky() {
    const wasFlaky = change.flaky !== null

    if (!canBeFlaky || !(await review.markFlaky([change], !wasFlaky))) {
      return
    }

    const undo = () => void review.markFlaky([change], wasFlaky)

    if (wasFlaky) {
      notify({ title: `${name} isn’t flaky`, body: "It needs a review again.", onUndo: undo })
    } else if (review.newIssuesOf(change).length > 0) {
      notify({
        title: "Marked as flaky",
        body: "Its new accessibility issues still need a decision.",
        onUndo: undo
      })
    } else if (hasRemovedMode(change)) {
      notify({
        title: "Marked as flaky",
        body: "The mode that was removed still needs a decision.",
        onUndo: undo
      })
    } else {
      advance(`Marked ${name} as flaky`, undo, "It won’t block pull requests.")
    }
  }

  return { canBeFlaky, open, move, decide, toggleFlaky }
}
