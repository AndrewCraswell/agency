import { orderBy, uniqBy } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import type { RunSummary } from "../model.ts"

interface ListedRun extends Pick<RunSummary, "branch" | "id" | "outcome" | "startedAt"> {
  commit?: string | null
  /** The commits that brought decisions about this run to its branch. */
  decisionCommits?: readonly string[] | undefined
}

/**
 * Finds the runs that nobody has to review anymore, because a newer run of the same branch has results, and the ID of
 * the newest one for each of them. While the newer one still takes pictures, or when it ended without any, the older one
 * keeps waiting. An approval starts a run too. If someone takes that approval back, its run says nothing anymore.
 */
export function findReplacedRuns(runs: readonly ListedRun[]): ReadonlyMap<string, string> {
  const newestFirst = orderBy(runs.filter(hasResults), ["startedAt"], ["desc"])
  const byBranch = Map.groupBy(newestFirst, ({ branch }) => branch)

  return new Map(
    runs.flatMap(({ id, branch, decisionCommits = [], outcome, startedAt }) => {
      const other = byBranch.get(branch)?.find(({ commit }) => !commit || !decisionCommits.includes(commit))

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

/** Whether a saved run has no answer yet. Nobody has to answer one whose pull request is closed. */
export const isWaiting = ({ review, isClosed }: Pick<RunRecord, "isClosed" | "review">): boolean => !review && !isClosed

/** Lists the saved runs that still wait for a review. */
export function listWaitingRuns<Run extends Pick<RunRecord, "branch" | "isClosed" | "review">>(
  runs: readonly Run[]
): readonly Run[] {
  return listNewestOfBranches(runs).filter(isWaiting)
}
