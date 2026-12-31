import { sumBy, uniq } from "es-toolkit"
import { plural } from "../../../../plural.ts"
import type { Change, Issue, ReviewSubmission, RunDetails } from "../../../../review/model.ts"
import { listScreenshots, type Screenshot } from "../../../../review/verdicts.ts"
import type { Review } from "../useReview.ts"

/** Why the issues that a project starts with are ignored. People see it beside each of them. */
export const STARTING_ISSUES = "There since the first pictures"

const FEW = ["", "One story", "Two stories"]

export interface FirstScreenshots {
  /** Nothing holds these up. */
  ready: readonly Screenshot[]
  /** These have accessibility issues, which someone can ignore. */
  withIssues: readonly Screenshot[]
  /** The stories that nobody can approve before they work. */
  broken: readonly Change[]
}

/** Whether someone can still approve this run as the start of a project, all at once. */
export function showsFirstPictures(run: RunDetails): boolean {
  return (
    run.isFirst &&
    run.outcome === "review" &&
    (run.overview
      ? run.overview.readyCount + run.overview.heldByIssuesCount > 0
      : listScreenshots(run.changes).some((screenshot) => isWaiting(screenshot) && !isBroken(screenshot)))
  )
}

export function sortScreenshots(run: RunDetails, { newIssuesIn }: Pick<Review, "newIssuesIn">): FirstScreenshots {
  const waiting = listScreenshots(run.changes).filter(isWaiting)
  const working = waiting.filter((screenshot) => !isBroken(screenshot))

  return {
    ready: working.filter((screenshot) => newIssuesIn(screenshot).length === 0),
    withIssues: working.filter((screenshot) => newIssuesIn(screenshot).length > 0),
    broken: uniq(waiting.filter(isBroken).map(({ change }) => change))
  }
}

/** The issues that hold up at least one of these screenshots, by story. */
export function listStartingIssues(
  withIssues: FirstScreenshots["withIssues"],
  { newIssuesIn }: Pick<Review, "newIssuesIn">
): ReadonlyMap<Change, readonly Issue[]> {
  const byChange = Map.groupBy(withIssues, ({ change }) => change)

  return new Map([...byChange].map(([change, screenshots]) => [change, uniq(screenshots.flatMap(newIssuesIn))]))
}

export const countIssues = (issues: ReadonlyMap<Change, readonly Issue[]>) =>
  sumBy([...issues.values()], ({ length }) => length)

/** Adds an approval of these screenshots to what someone decided before. */
export function approveFirst(
  decided: ReviewSubmission,
  approved: readonly Screenshot[],
  ignored: ReadonlyMap<Change, readonly Issue[]>
): ReviewSubmission {
  const verdicts = Object.fromEntries(
    [...Map.groupBy(approved, ({ change }) => change.id)].map(([id, screenshots]) => [
      id,
      { ...decided.verdicts[id], ...Object.fromEntries(screenshots.map(({ shot }) => [shot.id, "approved" as const])) }
    ])
  )

  const reasons = Object.fromEntries(
    [...ignored].map(([{ id }, issues]) => [
      id,
      { ...decided.acceptedIssues[id], ...Object.fromEntries(issues.map((issue) => [issue.id, STARTING_ISSUES])) }
    ])
  )

  return {
    ...decided,
    verdicts: { ...decided.verdicts, ...verdicts },
    acceptedIssues: { ...decided.acceptedIssues, ...reasons }
  }
}

/** Such as "Dialog, With video". */
export const nameOf = ({ title, subtitle }: Change) => `${title}, ${subtitle}`

/** A story whose test failed did load, so then there is something else to say about all of them. */
export const haveAllNotLoaded = (broken: readonly Change[]) => broken.every(({ failure }) => failure !== null)

/** Names the stories, unless there are more than fit into one line. */
export function describeBroken(broken: readonly Change[]): string {
  const count = FEW[broken.length] ?? plural(broken.length, "story", "stories")
  const isOne = broken.length === 1
  const problem = haveAllNotLoaded(broken) ? "didn’t load" : `${isOne ? "needs" : "need"} a fix`

  return broken.length < FEW.length
    ? `${count} ${problem}: ${broken.map(nameOf).join(" and ")}.`
    : `${count} ${problem}.`
}

/** What went wrong in a story, in one line. */
export function describeCause({ failure, shots }: Change): string {
  if (failure) {
    return firstLineOf(failure.details) || failure.title
  }

  const test = shots.find(({ hasFailed }) => hasFailed)?.test?.message

  return test?.title ?? "It has accessibility issues, and doesn’t allow any"
}

export const hasFailed = ({ shots }: Change) => shots.some((shot) => shot.hasFailed)

function firstLineOf(text: string): string {
  return text.trim().split("\n")[0] ?? ""
}

function isWaiting({ shot }: Screenshot): boolean {
  return shot.toDecide !== null && shot.verdict === null
}

function isBroken({ change, shot }: Screenshot): boolean {
  return shot.hasFailed || change.issues.some(({ canAccept, states }) => !canAccept && states[shot.id] === "new")
}
