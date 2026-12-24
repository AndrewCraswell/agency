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
  const isFlaky = change.flaky !== null
  // The last story of a review can be marked by mistake, so taking the mark away works after the review too.
  const showsFlaky = run.unit === "story" && (isFlaky || (review.isLive && change.needsDecision))
  const flakyProblem = isFlaky ? null : describeFlakyProblem(change)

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
    const isAllowed = verdict === "approved" ? !isBroken && review.findBlock(change) === null : review.canReject(change)

    if (review.isLive && change.needsDecision && isAllowed) {
      const undo = review.decide([change], verdict)
      advance(`${verdict === "approved" ? "Approved" : "Rejected"} ${name}`, undo)
    }
  }

  async function toggleFlaky() {
    const verdict = review.verdictOf(change)

    if (!showsFlaky || flakyProblem || !(await review.markFlaky([change], !isFlaky))) {
      return
    }

    // Nobody rejects what doesn't block, so a rejection from this review goes away with the mark.
    const restoreVerdict = !isFlaky && verdict === "rejected" ? review.decide([change], null) : null
    const undo = () => {
      restoreVerdict?.()
      void review.markFlaky([change], isFlaky)
    }

    if (isFlaky) {
      const body = verdict ? undefined : "It needs a review again."
      notify({ title: `${name} isn’t flaky`, body, onUndo: undo })
    } else if (verdict === "approved") {
      notify({ title: "Marked as flaky", body: "It won’t block pull requests.", onUndo: undo })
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

  return { showsFlaky, flakyProblem, open, move, decide, toggleFlaky }
}

/** Says why someone can't mark a story, or returns null when they can. The mark needs an approved picture to go with. */
function describeFlakyProblem({ status }: Change): string | null {
  if (status === "new") {
    return "A new story can’t be flaky yet"
  }

  return status === "removed" ? "A removed story can’t be flaky" : null
}
