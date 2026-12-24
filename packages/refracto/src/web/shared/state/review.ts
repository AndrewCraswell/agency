import { plural } from "../../../plural.ts"
import type { Change, Issue, RunSummary, Shot, Verdict } from "../../../review/model.ts"
import type { Status } from "../components/StatusIcon/StatusIcon.tsx"
import type { Draft } from "./drafts.ts"

export type ReviewGroupId = "attention" | "change" | "done" | "flaky" | "known"

export type EvidenceTab = "accessibility" | "tests" | "visual"

/** Why a story can't be approved yet, and where to look. */
export interface Block {
  reason: string
  label: string
  tab: EvidenceTab | "comments"
}

export interface Flag {
  status: Status
  label: string
}

/** What this person decided, or what the run has saved. */
export function verdictOf({ id, verdict, needsDecision }: Change, draft: Draft): Verdict | null {
  if (!needsDecision) {
    return null
  }

  const decision = draft.verdicts[id]

  return decision ? decision.verdict : verdict
}

/** Whether an issue is new, and nobody had accepted it when this review started. */
export function isOpenIssue({ isNew, isAccepted }: Issue): boolean {
  return isNew && !isAccepted
}

/** New issues that nobody has accepted. */
export function newIssuesOf({ id, issues }: Change, draft: Draft): readonly Issue[] {
  return issues.filter((issue) => isOpenIssue(issue) && draft.acceptedIssues[id]?.[issue.id] === undefined)
}

/** Whether a story is gone in one of its modes, or in all of them. */
export function hasRemovedMode({ shots }: Change): boolean {
  return shots.some(({ isRemoved }) => isRemoved)
}

/**
 * A story that already fails on main is set aside. So is one that changes on its own, unless it has a new issue or is gone
 * in one of its modes.
 */
export function isSetAside(change: Change, draft: Draft): boolean {
  return (
    !change.needsDecision ||
    (Boolean(change.flaky) &&
      !verdictOf(change, draft) &&
      newIssuesOf(change, draft).length === 0 &&
      !hasRemovedMode(change))
  )
}

export function isWaiting(change: Change, draft: Draft): boolean {
  return !verdictOf(change, draft) && !isSetAside(change, draft)
}

export function needsAttention(change: Change): boolean {
  return hasNewFailure(change) || change.isUncompared || change.issues.some(isOpenIssue)
}

function hasNewFailure({ failure, test, failsOnMain }: Change): boolean {
  return !failsOnMain && (failure !== null || Boolean(test?.failedCount))
}

export function groupOf(change: Change, draft: Draft): ReviewGroupId {
  if (verdictOf(change, draft)) {
    return "done"
  }

  if (isSetAside(change, draft)) {
    return change.needsDecision ? "flaky" : "known"
  }

  return needsAttention(change) ? "attention" : "change"
}

/** Whether there is anything to turn down. A failure in a flaky story doesn't block, and has no picture to reject. */
export function canReject(change: Change, draft: Draft): boolean {
  return change.needsDecision && !(change.flaky && hasNewFailure(change) && isSetAside(change, draft))
}

export function findBlock(change: Change, draft: Draft): Block | null {
  if (hasNewFailure(change) && (!change.flaky || isSetAside(change, draft))) {
    return change.failure
      ? { reason: "The story failed, so this can’t be approved", label: "Blocked by a failed story", tab: "tests" }
      : { reason: "A test failed, so this can’t be approved", label: "Blocked by a failed test", tab: "tests" }
  }

  if (change.isUncompared) {
    return {
      reason: "The approved picture isn’t on this computer, so this can’t be approved",
      label: "Blocked by a missing picture",
      tab: "visual"
    }
  }

  if (newIssuesOf(change, draft).length > 0) {
    return {
      reason: "New accessibility issues need a decision first",
      label: "Blocked by new issues",
      tab: "accessibility"
    }
  }

  return null
}

export function statusOfBlock({ tab }: Block): Status {
  if (tab === "tests") {
    return "failed"
  }

  return tab === "comments" ? "comment" : "warning"
}

/** The most important thing to know about a change before opening it. */
export function describeFlag(change: Change): Flag | null {
  const { failure, test, issues, status, isUncompared } = change
  const newIssueCount = issues.filter(isOpenIssue).length

  // In a story with something else to decide, a failure that is already on main isn't the news.
  if (hasNewFailure(change) || !change.needsDecision) {
    return { status: "failed", label: failure?.label ?? `${plural(test?.failedCount ?? 1, "test")} failed` }
  }

  if (isUncompared) {
    return { status: "warning", label: "Can’t compare" }
  }

  if (newIssueCount > 0) {
    return { status: "warning", label: plural(newIssueCount, "new issue") }
  }

  if (status === "new") {
    return { status: "new", label: "New" }
  }

  return status === "removed" ? { status: "removed", label: "Removed" } : null
}

/**
 * The mode that stands for a change: the one that nobody can compare, the first one that changed, or else one with a
 * picture to show. A mode that already fails on main isn't what changed, and a flaky story only waits for the modes that it
 * is gone in.
 */
export function leadShot({ shots, flaky, isUncompared, failsOnMain }: Change): Shot | null {
  const withPicture = shots.filter(({ after, before }) => after ?? before)
  const uncompared = withPicture.find(({ isBeforeMissing, isChanged }) => isUncompared && isBeforeMissing && isChanged)
  const removed = withPicture.find(({ isRemoved }) => flaky && isRemoved)
  const changed = withPicture.filter(({ isChanged }) => isChanged)
  const isNews = changed.find(({ hasFailed }) => !failsOnMain || !hasFailed)

  return uncompared ?? removed ?? isNews ?? changed[0] ?? withPicture[0] ?? shots[0] ?? null
}

/** Updates a run's counts with decisions that aren't submitted yet. */
export function countWithDraft({ outcome, counts }: RunSummary, draft: Draft): RunSummary["counts"] {
  if (outcome !== "review") {
    return counts
  }

  const next = { ...counts }

  for (const { verdict, saved, size, isOptional = false } of Object.values(draft.verdicts)) {
    if (saved) {
      next[saved] -= size
      next.decided -= 1
    }

    if (verdict) {
      next[verdict] += size
      next.decided += 1
    }

    // A flaky story only counts as changed while someone has decided on it.
    const added = Number(verdict !== null) - Number(saved !== null)

    if (isOptional) {
      next.changed += added * size
    } else {
      next.open -= added
    }
  }

  return next
}

/** Says how much a run changed, such as "18 stories". */
export function describeSize({ unit, counts }: RunSummary): string {
  return unit === "screenshot" ? plural(counts.changed, "screenshot") : plural(counts.changed, "story", "stories")
}
