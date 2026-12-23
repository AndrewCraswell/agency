import type { RunRecord } from "../../contracts/runRecord.ts"
import { holdsBackApprovals } from "../../engine/decisions.ts"

/** Leaves out the approvals that a rejected story holds back, for views that show what is in the baselines. */
export function withoutHeldApprovals(run: RunRecord): RunRecord {
  if (!holdsBackApprovals(run)) {
    return run
  }

  return {
    ...run,
    results: run.results.map((result) => ({
      ...result,
      decisions: {
        ...result.decisions,
        image: result.decisions.image === "accepted" ? null : result.decisions.image,
        violations: result.decisions.violations === "accepted" ? null : result.decisions.violations
      }
    }))
  }
}
