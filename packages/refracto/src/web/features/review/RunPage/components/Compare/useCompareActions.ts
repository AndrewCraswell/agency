import { useNavigate } from "@tanstack/react-router"
import { plural } from "../../../../../../plural.ts"
import { isOutdated } from "../../../../../../review/isOutdated.ts"
import type { Change, Issue, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { REVIEW_GROUPS } from "../../../../../../review/storyGroups.ts"
import { canBeFlaky, listScreenshots, sizeOf, type Screenshot } from "../../../../../../review/verdicts.ts"
import { useLazyGetLinesQuery } from "../../../../../shared/api/reviewApi.ts"
import { capitalize, formatMode } from "../../../../../shared/format.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useSetting } from "../../../../../shared/hooks/useSetting.ts"
import { findNext } from "../../../../../shared/state/review.ts"
import { listEdits, totals } from "../../../reviewWindow.ts"
import type { CommentsPanel } from "../../../useCommentsPanel.ts"
import type { Decided, Review } from "../../../useReview.ts"
import { describeFlakyProblem } from "./describeFlakyProblem.ts"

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

export type CompareActions = ReturnType<typeof useCompareActions>

/** Decides on the screenshot that is open, and moves through the run. */
export function useCompareActions({ run, current, review, comments, isBroken, onFinished }: CompareActionsOptions) {
  const navigate = useNavigate()
  const [loadLines] = useLazyGetLinesQuery()
  const notify = useNotify()
  const [advances] = useSetting("advances")
  const { change, shot } = current
  const { ordered } = review
  const name = `${change.title} ${change.subtitle}`
  /** Which screenshot of the story it was, when there is more than one. */
  const mode = change.size === null && change.shots.length > 1 ? formatMode(shot.modeName, shot.modeSize) : undefined
  const isFlaky = change.flaky !== null

  // The last story of a review can be marked by mistake, so taking the mark away works after the review too.
  const showsFlaky = !isOutdated(run) && change.size === null && (isFlaky || (review.isLive && change.needsDecision))

  const flakyProblem = isFlaky ? null : describeFlakyProblem(change)

  /** Where a story is: at the first screenshot that waits, or at a certain one. */
  const addressOf = (story: Change, screenshot = review.firstShot(story)) =>
    ({
      to: "/runs/$runId/$changeId",
      params: { runId: run.id, changeId: story.id },
      search: { ...comments.search, ...(screenshot && { mode: screenshot.id }) }
    }) as const

  const open = (story: Change, screenshot?: Screenshot["shot"]) => void navigate(addressOf(story, screenshot))

  function rowAddress(id: string, mode?: string) {
    return {
      to: "/runs/$runId/$changeId",
      params: { runId: run.id, changeId: id },
      search: { ...comments.search, ...(mode && { mode }) }
    } as const
  }

  async function moveInList(step: number) {
    const search = { ...review.edits, from: 0, count: 1, text: "", locate: change.id }
    const { data } = await loadLines({ id: run.id, search }, true)

    if (!data?.position) {
      notify({ title: "Couldn’t find this story", intent: "error" })

      return
    }

    const parts = REVIEW_GROUPS.filter((group) => data.groups[group] > 0)
    let { group, index } = data.position
    index += step

    if (index < 0 || index >= data.groups[group]) {
      group = parts[(parts.indexOf(group) + step + parts.length) % parts.length]!
      index = step < 0 ? data.groups[group] - 1 : 0
    }

    const result = await loadLines(
      { id: run.id, search: { ...review.edits, from: index, count: 1, text: "", group } },
      true
    )

    const row = result.data?.stories[0]

    if (row) {
      await navigate(rowAddress(row.id, row.waiting[0]))
    } else {
      notify({ title: "Couldn’t load the next story", intent: "error" })
    }
  }

  function move(step: number) {
    if (run.overview) {
      void moveInList(step)

      return
    }

    const position = ordered.findIndex(({ id }) => id === change.id)
    open(ordered[(position + step + ordered.length) % ordered.length] ?? change)
  }

  /** Goes on to the next screenshot that needs a decision, or to the last step when there is none. */
  function advance(title: string, { undo, waiting, nextDraft }: Decided, body?: string) {
    const left = run.overview && nextDraft ? totals(run.overview, nextDraft).counts.open : waiting.length

    if (left === 0) {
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

    if (advances && run.overview && !waiting.length && nextDraft) {
      void loadLines({ id: run.id, search: { from: 0, count: 1, text: "", ...listEdits(nextDraft) } }).then(
        ({ data }) => {
          const row = data?.stories[0]

          if (row) {
            void navigate(rowAddress(row.id, row.waiting[0]))
          } else {
            notify({ title: "Couldn’t load the next story", intent: "error" })
          }
        }
      )
    } else if (advances && next && !isStillWaiting) {
      open(next.change, next.shot)
    }
  }

  function decide(verdict: Verdict) {
    const isAllowed =
      verdict === "approved" ? !isBroken && review.findBlock(current) === null : review.canReject(current)

    if (review.isLive && shot.toDecide !== null && isAllowed) {
      advance(`${verdict === "approved" ? "Approved" : "Rejected"} ${name}`, review.decide([current], verdict), mode)
    }
  }

  function decideAll(screenshots: readonly Screenshot[], verdict: Verdict) {
    advance(`${capitalize(verdict)} ${plural(sizeOf(screenshots), "screenshot")}`, review.decide(screenshots, verdict))
  }

  function approveAll() {
    if (run.overview) {
      advance(`Approved ${plural(review.readyCount ?? 0, "screenshot")}`, review.approveAll())
    } else {
      decideAll(review.ready, "approved")
    }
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

  /** Nobody rejects what doesn't block, so rejections from this review go away with the mark. */
  function takeBackRejections(stories: readonly Change[]): Decided | null {
    const rejected = listScreenshots(stories).filter((other) => review.verdictOfShot(other) === "rejected")

    return rejected.length > 0 ? review.takeBack(rejected) : null
  }

  /** Marks several stories, and returns whether that was saved. */
  async function markFlaky(stories: readonly Change[]): Promise<boolean> {
    const unmarked = stories.filter(({ flaky }) => flaky === null)

    if (!(await review.markFlaky(unmarked, true))) {
      return false
    }

    const restored = takeBackRejections(unmarked)
    const isMarked = (other: Screenshot) => unmarked.some(({ id }) => id === other.change.id)
    const stillWaits = (other: Screenshot) => !canBeFlaky(other.shot) || review.newIssuesIn(other).length > 0

    const undo = () => {
      restored?.undo()
      void review.markFlaky(unmarked, false)
    }

    advance(
      `Marked ${plural(unmarked.length, "story", "stories")} as flaky`,
      { undo, waiting: review.open.filter((other) => !isMarked(other) || stillWaits(other)) },
      review.open.some((other) => isMarked(other) && stillWaits(other))
        ? "Some of them still need a decision."
        : "They won’t block pull requests."
    )

    return true
  }

  async function toggleFlaky() {
    const verdict = review.verdictOf(change)

    if (!showsFlaky || flakyProblem || !(await review.markFlaky([change], !isFlaky))) {
      return
    }

    const restored = isFlaky ? null : takeBackRejections([change])

    const undecided = change.shots.filter(
      (other) =>
        other.toDecide !== null && !canBeFlaky(other) && review.verdictOfShot({ change, shot: other }) !== "approved"
    )

    const undo = () => {
      restored?.undo()
      void review.markFlaky([change], isFlaky)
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
    } else if (undecided.length > 0) {
      const mode = undecided.some(({ isRemoved }) => isRemoved) ? "The mode that was removed" : "The new mode"
      notify({ title: "Marked as flaky", body: `${mode} still needs a decision.`, onUndo: undo })
    } else {
      const waiting = review.open.filter((other) => other.change.id !== change.id)
      advance(`Marked ${name} as flaky`, { undo, waiting }, "It won’t block pull requests.")
    }
  }

  return {
    approveAll,
    rowAddress,
    showsFlaky,
    flakyProblem,
    addressOf,
    open,
    move,
    decide,
    decideAll,
    ignoreIssue,
    markFlaky,
    toggleFlaky
  }
}
