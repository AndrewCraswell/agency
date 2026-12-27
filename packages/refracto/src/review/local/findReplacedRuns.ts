import type { RunSummary } from "../model.ts"

/**
 * Finds the runs that nobody has to review anymore, because a newer run of the same branch has results. While the newer
 * one still takes pictures, or when it ended without any, the older one keeps waiting.
 */
export function findReplacedRuns(
  runs: readonly Pick<RunSummary, "branch" | "id" | "outcome" | "startedAt">[]
): ReadonlySet<string> {
  const newest = new Map<string, string>()

  for (const run of runs.filter(hasResults)) {
    const known = newest.get(run.branch)

    if (known === undefined || known < run.startedAt) {
      newest.set(run.branch, run.startedAt)
    }
  }

  return new Set(
    runs.flatMap(({ id, branch, outcome, startedAt }) =>
      outcome === "review" && startedAt < (newest.get(branch) ?? startedAt) ? [id] : []
    )
  )
}

export function hasResults({ outcome }: Pick<RunSummary, "outcome">): boolean {
  return outcome !== "capturing" && outcome !== "failed"
}
