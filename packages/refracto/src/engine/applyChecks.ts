import { countBy } from "es-toolkit"
import type { Checks } from "../checks.ts"
import type { StoryResult } from "../contracts/runRecord.ts"

/** How far back a story's unstable runs count, with the run that is looking. */
export const RECENT_RUNS = 50

/** The captures in one run that disagreed with each other, by story and mode. */
export interface UnstableRun {
  id: string
  keys: readonly string[]
}

/**
 * Lets pass what the project's settings let pass. `earlier` has the runs before this one, the newest first.
 *
 * The approved picture stays what every later run compares with. So small changes that add up count from the moment that
 * together they are large enough.
 */
export function applyChecks(
  results: readonly StoryResult[],
  checks: Checks,
  earlier?: readonly UnstableRun[]
): StoryResult[] {
  return results.map(prepareChecks(checks, earlier))
}

/** Count the recent runs once, even when the captures come one at a time. */
export function prepareChecks(
  { ignoreBelowPercent, flakyAfterRuns, blocksNewIssues }: Checks,
  earlier: readonly UnstableRun[] = []
) {
  const unstableRuns = countBy(
    earlier.slice(0, RECENT_RUNS - 1).flatMap(({ keys }) => [...new Set(keys)]),
    (key) => key
  )

  const isOftenUnstable = (result: StoryResult) =>
    flakyAfterRuns !== null && (unstableRuns[result.key] ?? 0) + Number(wasUnstable(result)) >= flakyAfterRuns

  return (result: StoryResult) => {
    const compared = ignoreSmallChange(result, ignoreBelowPercent)
    const marked = isOftenUnstable(compared) ? callFlaky(compared) : compared

    return blocksNewIssues ? marked : acceptNewIssues(marked)
  }
}

/** Lists the captures that disagreed with each other in this run. What only an earlier run found counted there. */
export function listUnstable(results: readonly StoryResult[]): string[] {
  return results.flatMap((result) => (wasUnstable(result) ? [result.key] : []))
}

function wasUnstable({ outcome }: StoryResult): boolean {
  if (outcome.status !== "captured") {
    return false
  }

  const { visual } = outcome

  return visual.unstable === true && !(visual.status === "changed" && visual.unstableInRun)
}

function ignoreSmallChange(result: StoryResult, limit: number): StoryResult {
  const { outcome } = result

  if (outcome.status !== "captured" || outcome.visual.status !== "changed") {
    return result
  }

  const { baseline, comparison } = outcome.visual

  // When only an earlier run found the story unstable, the captures of this one agreed.
  const unstable = wasUnstable(result)

  return comparison.status === "different" && (comparison.differentPixels / comparison.totalPixels) * 100 < limit
    ? { ...result, outcome: { ...outcome, visual: { status: "unchanged", image: baseline, unstable } } }
    : result
}

/** The same rule as for people: only a story with an approved picture can be flaky. One that never worked would pass. */
function callFlaky(result: StoryResult): StoryResult {
  return result.baseline?.image && result.outcome.status !== "removed" ? { ...result, isFlaky: true } : result
}

/** They then count as issues that the project has already, so they are still listed. */
function acceptNewIssues(result: StoryResult): StoryResult {
  const { outcome } = result

  if (outcome.status !== "captured" || outcome.accessibility.status !== "checked") {
    return result
  }

  const { accessibility } = outcome
  const violations = accessibility.violations.map((violation) => ({ ...violation, isNew: false }))

  return { ...result, outcome: { ...outcome, accessibility: { ...accessibility, violations } } }
}
