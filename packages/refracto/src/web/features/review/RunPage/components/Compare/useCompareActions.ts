import { useNavigate } from "@tanstack/react-router"
import { plural } from "../../../../../../plural.ts"
import type { Change, Issue, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { sizeOf, type Screenshot } from "../../../../../../review/verdicts.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useSetting } from "../../../../../shared/hooks/useSetting.ts"
import { findNext, hasRemovedMode } from "../../../../../shared/state/review.ts"
import type { CommentsPanel } from "../../../useCommentsPanel.ts"
import type { Decided, Review } from "../../../useReview.ts"

export interface CompareActionsOptions {
  run: RunDetails
  /** The screenshot that is open. */
  current: Screenshot
  review: Review
  comments: CommentsPanel
  /** A picture didn't load, so nobody can approve what it shows. */
  isBroken: boolean
  /** Called when nothing is left to decide. */
  onFinished: () => void
}

/** Decides on the screenshot that is open, and moves through the run. */
export function useCompareActions({ run, current, review, comments, isBroken, onFinished }: CompareActionsOptions) {
  const navigate = useNavigate()
  const notify = useNotify()
  const [advances] = useSetting("advances")
  const { change, shot } = current
  const { ordered } = review
  const name = `${change.title} ${change.subtitle}`
  /** Which screenshot of the story it was, when there is more than one. */
  const modeName = change.size === null && change.shots.length > 1 ? shot.label : undefined
  const isFlaky = change.flaky !== null
  // The last story of a review can be marked by mistake, so taking the mark away works after the review too.
  const showsFlaky = change.size === null && (isFlaky || (review.isLive && change.needsDecision))
  const flakyProblem = isFlaky ? null : describeFlakyProblem(change)

  /** Opens a story at the first screenshot that waits, or at a certain one. */
  function open(story: Change, screenshot = review.firstShot(story)) {
    void navigate({
      to: "/runs/$runId/$changeId",
      params: { runId: run.id, changeId: story.id },
      search: { ...comments.search, ...(screenshot && { mode: screenshot.id }) }
    })
  }

  function move(step: number) {
    const position = ordered.findIndex(({ id }) => id === change.id)
    open(ordered[(position + step + ordered.length) % ordered.length] ?? change)
  }

  /** Goes on to the next screenshot that needs a decision, or to the last step when there is none. */
  function advance(title: string, { undo, waiting }: Decided, body?: string) {
    if (waiting.length === 0) {
      onFinished()
      return
    }

    notify({
      title,
      body,
      onUndo() {
        undo()
        open(change, shot)
      }
    })

    const isStillWaiting = waiting.some((other) => other.change.id === change.id && other.shot.id === shot.id)
    const next = findNext(ordered, current, waiting)

    if (advances && next && !isStillWaiting) {
      open(next.change, next.shot)
    }
  }

  function decide(verdict: Verdict) {
    const isAllowed =
      verdict === "approved" ? !isBroken && review.findBlock(current) === null : review.canReject(current)

    if (review.isLive && shot.toDecide !== null && isAllowed) {
      advance(
        `${verdict === "approved" ? "Approved" : "Rejected"} ${name}`,
        review.decide([current], verdict),
        modeName
      )
    }
  }

  function approveAll() {
    advance(`Approved ${plural(sizeOf(review.ready), "screenshot")}`, review.decide(review.ready, "approved"))
  }

  function ignoreIssue(issue: Issue, reason: string) {
    const decided = review.ignoreIssue(change, issue, reason)

    // Where only issues need a look, this was the decision. A picture still needs one of its own.
    if (shot.toDecide === "issues" && review.newIssuesIn(current).length === 1) {
      advance("Issue ignored", decided, name)
    } else {
      notify({ title: "Issue ignored", body: issue.title, onUndo: decided.undo })
    }
  }

  async function toggleFlaky() {
    const verdict = review.verdictOf(change)

    if (!showsFlaky || flakyProblem || !(await review.markFlaky(change, !isFlaky))) {
      return
    }

    // Nobody rejects what doesn't block, so rejections from this review go away with the mark.
    const rejected = isFlaky
      ? []
      : change.shots
          .map((other) => ({ change, shot: other }))
          .filter((other) => review.verdictOfShot(other) === "rejected")
    const restored = rejected.length > 0 ? review.takeBack(rejected) : null
    const undo = () => {
      restored?.undo()
      void review.markFlaky(change, isFlaky)
    }

    if (isFlaky) {
      const body = verdict ? undefined : "It needs a review again."
      notify({ title: `${name} isn’t flaky`, body, onUndo: undo })
    } else if (verdict === "approved") {
      notify({ title: "Marked as flaky", body: "It won’t block pull requests.", onUndo: undo })
    } else if (change.shots.some((other) => review.newIssuesIn({ change, shot: other }).length > 0)) {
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
      const waiting = review.open.filter((other) => other.change.id !== change.id)
      advance(`Marked ${name} as flaky`, { undo, waiting }, "It won’t block pull requests.")
    }
  }

  return { showsFlaky, flakyProblem, open, move, decide, approveAll, ignoreIssue, toggleFlaky }
}

/** Says why someone can't mark a story, or returns null when they can. The mark needs an approved picture to go with. */
function describeFlakyProblem({ status }: Change): string | null {
  if (status === "new") {
    return "A new story can’t be flaky yet"
  }

  return status === "removed" ? "A removed story can’t be flaky" : null
}
