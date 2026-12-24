import type { AccessibilityResult, StoryResult } from "../contracts/runRecord.ts"
import { hasFailedAccessibility, needsReview } from "./gate.ts"

/**
 * Leaves out the steps of the test and the passed checks when nobody has to look at a story. A review doesn't show such a
 * story, and in most runs that is nearly all of them.
 */
export function leaveOutDetails(result: StoryResult): StoryResult {
  const { outcome } = result

  if (
    outcome.status !== "captured" ||
    outcome.visual.unstable === true ||
    hasFailedAccessibility(result) ||
    needsReview(result, "image") ||
    needsReview(result, "violations")
  ) {
    return result
  }

  return {
    ...result,
    outcome: { ...outcome, test: undefined, accessibility: leaveOutPasses(outcome.accessibility) }
  }
}

export function leaveOutPasses<Result extends AccessibilityResult>(result: Result): Result {
  return "passes" in result ? { ...result, passes: undefined } : result
}

/** Lists the rules that any of these stories passes. */
export function listPassedRules(results: readonly StoryResult[]): ReadonlySet<string> {
  return new Set(
    results.flatMap(({ outcome }) =>
      outcome.status === "captured" && outcome.accessibility.status === "checked"
        ? Object.keys(outcome.accessibility.passes ?? {})
        : []
    )
  )
}
