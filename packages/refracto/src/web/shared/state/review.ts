import { plural } from "../../../plural.ts"
import { leadShot } from "../../../review/leadShot.ts"
import type { Change, RunSummary, Shot } from "../../../review/model.ts"
import type { Block } from "../../../review/storyGroups.ts"
import { canBeFlaky, isShotWaiting, type Decisions, type Screenshot } from "../../../review/verdicts.ts"
import type { Status } from "../components/StatusIcon/StatusIcon.tsx"
import type { Draft } from "./drafts.ts"

/** Whether there is anything to turn down. A failure in a flaky story doesn't block, and has no picture to reject. */
export function canReject({ change, shot }: Screenshot): boolean {
  return shot.toDecide !== null && !(change.flaky && shot.hasFailed && canBeFlaky(shot))
}

export function statusOfBlock({ tab }: Block): Status {
  if (tab === "tests") {
    return "failed"
  }

  return tab === "comments" ? "comment" : "warning"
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
