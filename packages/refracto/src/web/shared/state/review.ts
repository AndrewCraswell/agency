import { plural } from "../../../plural.ts"
import type { Change, RunSummary, Shot, Verdict } from "../../../review/model.ts"
import {
  isOpenIssue,
  isShotWaiting,
  newIssuesIn,
  verdictOfShot,
  type Decisions,
  type Screenshot
} from "../../../review/verdicts.ts"
import type { Status } from "../components/StatusIcon/StatusIcon.tsx"
import type { Draft } from "./drafts.ts"

export type ReviewGroupId = "attention" | "change" | "done" | "flaky" | "known"

export type EvidenceTab = "accessibility" | "tests" | "visual"

/** Why a screenshot can't be approved yet, and where to look. */
export interface Block {
  reason: string
  label: string
  tab: EvidenceTab | "comments"
}

/** What was decided about a story. That takes a decision about each of its screenshots, and one rejection is enough. */
export function verdictOf(change: Change, decisions: Decisions): Verdict | null {
  if (isWaiting(change, decisions)) {
    return null
  }

  const verdicts = change.shots.map((shot) => verdictOfShot({ change, shot }, decisions))

  return (["rejected", "approved"] as const).find((verdict) => verdicts.includes(verdict)) ?? null
}

/** Whether the run waits for a decision about one of the story's screenshots. */
export function isWaiting(change: Change, decisions: Decisions): boolean {
  return change.shots.some((shot) => isShotWaiting({ change, shot }, decisions))
}

/** A story without a decision that nobody waits for: it already fails on main, or it changes on its own. */
export function isSetAside(change: Change, decisions: Decisions): boolean {
  return !isWaiting(change, decisions) && verdictOf(change, decisions) === null
}

/** Whether a story is gone in one of its modes, or in all of them. */
export function hasRemovedMode({ shots }: Change): boolean {
  return shots.some(({ isRemoved }) => isRemoved)
}

export function needsAttention(change: Change): boolean {
  return change.shots.some(hasNewFailure) || change.shots.some(isUncompared) || change.issues.some(isOpenIssue)
}

/** A mode that already fails on main has nothing to decide. */
function hasNewFailure({ hasFailed, toDecide }: Shot): boolean {
  return hasFailed && toDecide !== null
}

function isUncompared({ isUncompared: cannotCompare = false }: Shot): boolean {
  return cannotCompare
}

export function groupOf(change: Change, decisions: Decisions): ReviewGroupId {
  if (verdictOf(change, decisions)) {
    return "done"
  }

  if (isSetAside(change, decisions)) {
    return change.needsDecision ? "flaky" : "known"
  }

  return needsAttention(change) ? "attention" : "change"
}

/** Whether there is anything to turn down. A failure in a flaky story doesn't block, and has no picture to reject. */
export function canReject({ change, shot }: Screenshot): boolean {
  return shot.toDecide !== null && !(change.flaky && shot.hasFailed)
}

export function findBlock(screenshot: Screenshot, decisions: Decisions): Block | null {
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

export function statusOfBlock({ tab }: Block): Status {
  if (tab === "tests") {
    return "failed"
  }

  return tab === "comments" ? "comment" : "warning"
}

/**
 * The mode that stands for a story: the one that nobody can compare, the first one to decide on, or else one with a picture
 * to show. A flaky story only waits for the modes that it is gone in.
 */
export function leadShot({ shots, flaky }: Change): Shot | null {
  const withPicture = shots.filter(({ after, before }) => after ?? before)
  const toDecide = withPicture.filter((shot) => shot.toDecide !== null)

  return (
    withPicture.find(isUncompared) ??
    withPicture.find(({ isRemoved }) => flaky && isRemoved) ??
    toDecide.find(({ isChanged }) => isChanged) ??
    toDecide[0] ??
    withPicture.find(({ isChanged }) => isChanged) ??
    withPicture[0] ??
    shots[0] ??
    null
  )
}

/** The mode to open a story in: the one that stands for it, unless that has a decision and another one waits. */
export function firstShot(change: Change, decisions: Decisions): Shot | null {
  const lead = leadShot(change)
  const waiting = change.shots.filter((shot) => isShotWaiting({ change, shot }, decisions))

  return lead && waiting.includes(lead) ? lead : (waiting[0] ?? lead)
}

/** Where to go after a decision: another mode of the same story, then the stories below it, then those above. */
export function findNext(
  ordered: readonly Change[],
  { change, shot }: Screenshot,
  waiting: readonly Screenshot[]
): Screenshot | null {
  const position = ordered.findIndex(({ id }) => id === change.id)
  const others = [...ordered.slice(position + 1), ...ordered.slice(0, position)]
  const inOrder = (story: Change) => waiting.filter((other) => other.change.id === story.id)
  const own = inOrder(change).filter((other) => other.shot.id !== shot.id)
  const indexOf = ({ id }: Shot) => change.shots.findIndex((other) => other.id === id)

  return own.find((other) => indexOf(other.shot) > indexOf(shot)) ?? own[0] ?? others.flatMap(inOrder)[0] ?? null
}

/** A run's counts, with the decisions that aren't submitted yet. */
export function countWithDraft({ outcome, counts }: RunSummary, draft: Draft): RunSummary["counts"] {
  return outcome === "review" || outcome === "unchanged" ? (draft.counts ?? counts) : counts
}

/** Says how much a run changed, such as "18 screenshots". */
export function describeSize({ counts }: RunSummary): string {
  return plural(counts.changed, "screenshot")
}
