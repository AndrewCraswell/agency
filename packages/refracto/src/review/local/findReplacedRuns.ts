import { uniqBy } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import type { RunSummary } from "../model.ts"

/**
 * Finds the runs that nobody has to review anymore, because a newer run of the same branch has results, and the ID of
 * the newest one for each of them. While the newer one still takes pictures, or when it ended without any, the older one
 * keeps waiting.
 */
export function findReplacedRuns(
  runs: readonly Pick<RunSummary, "branch" | "id" | "outcome" | "startedAt">[]
): ReadonlyMap<string, string> {
  const newest = new Map<string, { id: string; startedAt: string }>()

  for (const run of runs.filter(hasResults)) {
    const known = newest.get(run.branch)

    if (known === undefined || known.startedAt < run.startedAt) {
      newest.set(run.branch, run)
    }
  }

  return new Map(
    runs.flatMap(({ id, branch, outcome, startedAt }) => {
      const other = newest.get(branch)

      return isUnanswered({ outcome }) && other && startedAt < other.startedAt ? [[id, other.id] as const] : []
    })
  )
}

/** Whether the run has changes that nobody answered. */
export const isUnanswered = ({ outcome }: Pick<RunSummary, "outcome">): boolean =>
  outcome === "review" || outcome === "closed"

export function hasResults({ outcome }: Pick<RunSummary, "outcome">): boolean {
  return outcome !== "capturing" && outcome !== "failed"
}

/** Leaves out the saved runs that a newer one replaced. The list has the newest ones first, and all of them have results. */
export function listNewestOfBranches<Run extends { branch: string }>(runs: readonly Run[]): readonly Run[] {
  return uniqBy(runs, ({ branch }) => branch)
}

/** Lists the saved runs that still wait for a review. Nobody has to answer one whose pull request is closed. */
export function listWaitingRuns(runs: readonly RunRecord[]): readonly RunRecord[] {
  return listNewestOfBranches(runs).filter(({ review, isClosed }) => !review && !isClosed)
}
