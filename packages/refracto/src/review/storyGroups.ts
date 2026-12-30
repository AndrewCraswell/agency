import { isUncompared } from "./leadShot.ts"
import type { Verdict } from "./model.ts"
import {
  isOpenIssue,
  isShotWaiting,
  newIssuesIn,
  verdictOfShot,
  type Decidable,
  type DecidableChange,
  type DecidableShot,
  type Decisions
} from "./verdicts.ts"

/** The parts of the list of stories, in the order that people review them. */
export const REVIEW_GROUPS = ["attention", "change", "flaky", "known", "done"] as const

export type ReviewGroupId = (typeof REVIEW_GROUPS)[number]

export type EvidenceTab = "accessibility" | "tests" | "visual"

/** Why a screenshot can't be approved yet, and where to look. */
export interface Block {
  reason: string
  label: string
  tab: EvidenceTab | "comments"
}

/** What was decided about a story. That takes a decision about each of its screenshots, and one rejection is enough. */
export function verdictOf(change: DecidableChange, decisions: Decisions): Verdict | null {
  if (isWaiting(change, decisions)) {
    return null
  }

  const verdicts = change.shots.map((shot) => verdictOfShot({ change, shot }, decisions))

  return (["rejected", "approved"] as const).find((verdict) => verdicts.includes(verdict)) ?? null
}

/** Whether the run waits for a decision about one of the story's screenshots. */
export function isWaiting(change: DecidableChange, decisions: Decisions): boolean {
  return change.shots.some((shot) => isShotWaiting({ change, shot }, decisions))
}

/** A story without a decision that nobody waits for: it already fails on main, or it changes on its own. */
export function isSetAside(change: DecidableChange, decisions: Decisions): boolean {
  return !isWaiting(change, decisions) && verdictOf(change, decisions) === null
}

export function needsAttention(change: DecidableChange): boolean {
  return change.shots.some(hasNewFailure) || change.shots.some(isUncompared) || change.issues.some(isOpenIssue)
}

/** A mode that already fails on main has nothing to decide. */
function hasNewFailure({ hasFailed, toDecide }: DecidableShot): boolean {
  return hasFailed && toDecide !== null
}

export function groupOf(change: DecidableChange, decisions: Decisions): ReviewGroupId {
  if (verdictOf(change, decisions)) {
    return "done"
  }

  if (isSetAside(change, decisions)) {
    return change.needsDecision ? "flaky" : "known"
  }

  return needsAttention(change) ? "attention" : "change"
}

export function findBlock(screenshot: Decidable, decisions: Decisions): Block | null {
  const { change, shot } = screenshot

  if (hasNewFailure(shot)) {
    return change.failure
      ? { reason: "The story failed, so this can’t be approved", label: "Blocked by a failed story", tab: "tests" }
      : { reason: "A test failed, so this can’t be approved", label: "Blocked by a failed test", tab: "tests" }
  }

  if (isUncompared(shot)) {
    return {
      reason: "The approved picture isn’t on this computer, so this can’t be approved",
      label: "Blocked by a missing picture",
      tab: "visual"
    }
  }

  if (newIssuesIn(screenshot, decisions).length > 0) {
    return {
      reason: "New accessibility issues need a decision first",
      label: "Blocked by new issues",
      tab: "accessibility"
    }
  }

  return null
}
