import { partition, sumBy, uniq } from "es-toolkit"
import type { Change, Issue, RunSummary, Shot, Verdict } from "./model.ts"

/** Decisions that the run doesn't have yet. */
export interface Decisions {
  /** By change ID and then shot ID. Null takes back a decision that the run already has. */
  verdicts: Readonly<Record<string, Readonly<Record<string, Verdict | null | undefined>>>>
  /** Why each new issue is ignored, by change ID and then issue ID. */
  acceptedIssues: Readonly<Record<string, Readonly<Record<string, string>>>>
}

/** A story in one mode, which is what people decide on. */
export interface Screenshot {
  change: Change
  shot: Shot
}

/** What says whether someone has to decide about a mode, and whether they can. */
export type DecidableShot = Pick<
  Shot,
  "hasFailed" | "id" | "isNew" | "isRemoved" | "isUncompared" | "toDecide" | "verdict"
>

type DecidableIssue = Pick<Issue, "id" | "states">

/** The same about a story. It doesn't need the story's pictures, so a server can also ask it about thousands of them. */
export interface DecidableChange extends Pick<Change, "failure" | "flaky" | "id" | "needsDecision"> {
  shots: readonly DecidableShot[]
  issues: readonly DecidableIssue[]
}

/** A `Screenshot` with only that. */
export interface Decidable {
  change: DecidableChange
  shot: DecidableShot
}

export const NO_DECISIONS: Decisions = { verdicts: {}, acceptedIssues: {} }

export function listScreenshots(changes: readonly Change[]): readonly Screenshot[] {
  return changes.flatMap((change) => change.shots.map((shot) => ({ change, shot })))
}

/** Whether an issue is new in any mode, and nobody had ignored it there when this review started. */
export function isOpenIssue({ states }: Pick<Issue, "states">): boolean {
  return Object.values(states).includes("new")
}

/** Issues that are new in this mode and that nobody ignores. */
export function newIssuesIn<Found extends DecidableIssue>(
  { change, shot }: { change: { id: string; issues: readonly Found[] }; shot: { id: string } },
  decisions: Decisions
): readonly Found[] {
  return change.issues.filter(({ id, states }) => states[shot.id] === "new" && !isIgnored(change, id, decisions))
}

/**
 * What this person decided about a screenshot, or what the run has saved. When only new issues need a look, ignoring the
 * last one is the decision.
 */
export function verdictOfShot({ change, shot }: Decidable, decisions: Decisions): Verdict | null {
  if (shot.toDecide === null) {
    return null
  }

  const decision = decisions.verdicts[change.id]?.[shot.id]

  const isSettled =
    shot.toDecide === "issues" &&
    change.issues.some(({ id, states }) => states[shot.id] === "new" && isIgnored(change, id, decisions)) &&
    newIssuesIn({ change, shot }, decisions).length === 0

  return (decision === undefined ? shot.verdict : decision) ?? (isSettled ? "approved" : null)
}

/**
 * Whether the mark of a flaky story covers this mode. The mark belongs to an approved picture, so a mode that is new or
 * gone needs a decision like in any other story.
 */
export function canBeFlaky({ isNew, isRemoved }: Pick<Shot, "isNew" | "isRemoved">): boolean {
  return !isNew && !isRemoved
}

/**
 * Whether a run waits for a decision about this screenshot. The picture of a flaky story can change at any time, so nobody
 * has to decide on it. Its new issues still need a decision, and so does a mode that the mark doesn't cover.
 */
export function isShotWaiting(screenshot: Decidable, decisions: Decisions): boolean {
  const { change, shot } = screenshot
  const isExcused = shot.toDecide === "picture" && change.flaky !== null && canBeFlaky(shot)

  return (
    shot.toDecide !== null &&
    verdictOfShot(screenshot, decisions) === null &&
    (!isExcused || newIssuesIn(screenshot, decisions).length > 0)
  )
}

/** Counts screenshots, and leaves out those that nobody has to look at. */
export function countScreenshots(changes: readonly Change[], decisions: Decisions): RunSummary["counts"] {
  const counts = { changed: 0, approved: 0, rejected: 0, open: 0 }

  for (const change of changes) {
    // The examples of a change that many screenshots share all have the same decision, which covers the others too.
    const shots = change.size === null ? change.shots : change.shots.slice(0, 1)

    for (const shot of shots) {
      const verdict = verdictOfShot({ change, shot }, decisions)

      if (verdict || isShotWaiting({ change, shot }, decisions)) {
        counts.changed += change.size ?? 1
        counts[verdict ?? "open"] += change.size ?? 1
      }
    }
  }

  return counts
}

/** How many screenshots these stand for. The examples of a change that many screenshots share stand for all of those. */
export function sizeOf(screenshots: readonly Screenshot[]): number {
  const [examples, single] = partition([...screenshots], ({ change }) => change.size !== null)

  return single.length + sumBy(uniq(examples.map(({ change }) => change)), ({ size }) => size ?? 0)
}

function isIgnored({ id }: Pick<Change, "id">, issueId: string, { acceptedIssues }: Decisions): boolean {
  return acceptedIssues[id]?.[issueId] !== undefined
}
