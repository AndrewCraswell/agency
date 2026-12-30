import type { RunFilter } from "./contracts/recordStore.ts"
import type { RunRecord } from "./contracts/runRecord.ts"

type FilteredRun = Pick<RunRecord, "branch" | "id" | "onlyStories" | "pullRequest">

/** Says whether a run belongs into a list. */
export function isIncluded(run: FilteredRun, { after, before, branch, pullRequest }: RunFilter): boolean {
  if ((before !== undefined && run.id >= before) || (after !== undefined && run.id <= after)) {
    return false
  }

  if (branch === undefined && pullRequest === undefined) {
    return true
  }

  // A run of named stories says nothing about its branch.
  return (
    !run.onlyStories &&
    (branch === undefined || run.branch === branch) &&
    (pullRequest === undefined || run.pullRequest?.number === pullRequest)
  )
}
