import type { RunSummary } from "../contracts/reporter.ts"
import type { Decision, RunRecord, StoryResult } from "../contracts/runRecord.ts"

export type ReviewPart = "image" | "violations"

/** Whether a person must decide on this part of a result before it can pass. */
export function needsReview(result: StoryResult, part: ReviewPart): boolean {
  const { outcome } = result

  if (outcome.status === "failed") {
    return false
  }

  if (outcome.status === "removed") {
    return part === "image"
  }

  return part === "image" ? outcome.visual.status !== "unchanged" : hasNewViolations(result)
}

export function passes(result: StoryResult): boolean {
  const isSettled = (part: ReviewPart, decision: Decision | null) =>
    !needsReview(result, part) || decision === "accepted"

  return (
    result.outcome.status !== "failed" &&
    !hasFailedAccessibility(result) &&
    isSettled("image", result.decisions.image) &&
    isSettled("violations", result.decisions.violations)
  )
}

/** Accessibility problems that no one can accept: axe itself failed, or the story allows no violations. */
export function hasFailedAccessibility({ outcome }: StoryResult): boolean {
  if (outcome.status !== "captured") {
    return false
  }

  const { accessibility } = outcome

  return (
    accessibility.status === "failed" ||
    (accessibility.status === "checked" && accessibility.strict && accessibility.violations.length > 0)
  )
}

export function hasNewViolations({ outcome }: StoryResult): boolean {
  return (
    outcome.status === "captured" &&
    outcome.accessibility.status === "checked" &&
    !outcome.accessibility.strict &&
    outcome.accessibility.violations.some(({ isNew }) => isNew)
  )
}

export function summarizeRun(run: RunRecord): RunSummary {
  const count = (matches: (result: StoryResult) => boolean) => run.results.filter(matches).length
  const countVisual = (status: string) =>
    count(({ outcome }) => outcome.status === "captured" && outcome.visual.status === status)

  return {
    passed: run.results.every(passes),
    total: run.results.length,
    unchanged: countVisual("unchanged"),
    changed: countVisual("changed"),
    new: countVisual("new"),
    removed: count(({ outcome }) => outcome.status === "removed"),
    failed: count(({ outcome }) => outcome.status === "failed"),
    unstable: count(
      ({ outcome }) => outcome.status === "captured" && outcome.visual.status !== "new" && outcome.visual.unstable
    ),
    accessibilityFailures: count((result) => hasNewViolations(result) || hasFailedAccessibility(result))
  }
}
