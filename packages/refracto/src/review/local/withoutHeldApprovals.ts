import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"

/** Leaves out the approvals that a rejected story holds back, for views that show what is in the baselines. */
export function withoutHeldApprovals(run: RunRecord): RunRecord {
  return { ...run, results: run.results.map(withoutHeld) }
}

function withoutHeld(result: StoryResult): StoryResult {
  const { decisions, heldApprovals = [] } = result

  return {
    ...result,
    decisions: {
      ...decisions,
      image: heldApprovals.includes("image") ? null : decisions.image,
      violations: heldApprovals.includes("violations") ? null : decisions.violations
    }
  }
}
