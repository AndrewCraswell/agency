import { omit, pick } from "es-toolkit"
import type { Change, Issue, ReviewSubmission, RunDetails, Verdict } from "../../../review/model.ts"
import { useSetFlakyMutation } from "../../shared/api/reviewApi.ts"
import { useAttempt } from "../../shared/hooks/useAttempt.ts"
import { EMPTY_DRAFT, useDrafts } from "../../shared/state/drafts.ts"
import {
  findBlock,
  groupOf,
  isSetAside,
  isWaiting,
  newIssuesOf,
  verdictOf,
  type ReviewGroupId
} from "../../shared/state/review.ts"

export interface ReviewGroup {
  id: ReviewGroupId
  label: string
  changes: readonly Change[]
}

/** The same order in the overview, the list, and the keyboard. */
const GROUPS: readonly { id: ReviewGroupId; label: string }[] = [
  { id: "attention", label: "Needs attention" },
  { id: "change", label: "Changes" },
  { id: "flaky", label: "Flaky, set aside" },
  { id: "known", label: "Already failing on main" },
  { id: "done", label: "Reviewed" }
]

export type Review = ReturnType<typeof useReview>

/** What is left, what is blocked, and everything a reviewer can do about it. Nothing is final until they submit. */
export function useReview(run: RunDetails) {
  const saved = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const update = useDrafts((store) => store.update)
  const attempt = useAttempt()
  const [setFlaky] = useSetFlakyMutation()
  const isLive = run.outcome === "review"
  const draft = isLive ? saved : EMPTY_DRAFT
  const groups: ReviewGroup[] = GROUPS.map((group) => ({
    ...group,
    changes: run.changes.filter((change) => groupOf(change, draft) === group.id)
  })).filter(({ changes }) => changes.length > 0)
  const open = run.changes.filter((change) => isWaiting(change, draft))

  /** Saves a decision on this device. Returns a function that takes it back. */
  function decide(changes: readonly Change[], verdict: Verdict | null) {
    const ids = changes.map(({ id }) => id)
    const before = pick({ ...draft.verdicts }, ids)
    const decisions = Object.fromEntries(
      changes.map((change) => [
        change.id,
        {
          verdict,
          saved: change.verdict,
          size: change.size,
          wasOpen: isWaiting(change, EMPTY_DRAFT)
        }
      ])
    )
    update(run.id, (current) => ({ ...current, verdicts: { ...current.verdicts, ...decisions } }))

    return () =>
      update(run.id, (current) => ({
        ...current,
        verdicts: { ...omit({ ...current.verdicts }, ids), ...before }
      }))
  }

  return {
    isLive,
    groups,
    /** Every change in the order people review them. */
    ordered: groups.flatMap(({ changes }) => changes),
    open,
    ready: open.filter((change) => !findBlock(change, draft)),
    note: draft.note,
    verdictOf: (change: Change) => verdictOf(change, draft),
    isSetAside: (change: Change) => isSetAside(change, draft),
    isWaiting: (change: Change) => isWaiting(change, draft),
    newIssuesOf: (change: Change) => newIssuesOf(change, draft),
    findBlock: (change: Change) => findBlock(change, draft),
    decide,
    setNote: (note: string) => update(run.id, (current) => ({ ...current, note })),
    acceptIssue: (change: Change, issue: Issue, reason: string) =>
      update(run.id, (current) => ({
        ...current,
        acceptedIssues: {
          ...current.acceptedIssues,
          [change.id]: { ...current.acceptedIssues[change.id], [issue.id]: reason }
        }
      })),
    markFlaky: (changes: readonly Change[], isFlaky: boolean) =>
      attempt(() => setFlaky({ changeIds: changes.map(({ id }) => id), isFlaky }).unwrap()),
    toSubmission: (note: string): ReviewSubmission => ({
      verdicts: Object.fromEntries(
        run.changes.flatMap((change) => {
          const verdict = verdictOf(change, draft)

          return verdict ? [[change.id, verdict]] : []
        })
      ),
      acceptedIssues: draft.acceptedIssues,
      note
    })
  }
}
