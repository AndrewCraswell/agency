import type { RunRecord } from "../contracts/runRecord.ts"

/**
 * Whether nothing was approved before this run, here or in an earlier environment. It can't make anything worse, so what
 * fails in it is only where the project starts from.
 */
export function isFirstRun({ onlyStories, results }: Pick<RunRecord, "onlyStories" | "results">): boolean {
  return (
    !onlyStories &&
    results.length > 0 &&
    results.every(
      ({ baseline, outcome }) =>
        baseline === null &&
        !(outcome.status === "captured" && outcome.visual.status === "new" && outcome.visual.previous)
    )
  )
}
