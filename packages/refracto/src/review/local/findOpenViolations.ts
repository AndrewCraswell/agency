import type { RunRecord, StoryResult, Violation } from "../../contracts/runRecord.ts"
import { isOnMain } from "../../engine/mainBranch.ts"

export interface OpenViolation {
  /** The mode it was found in first. */
  result: StoryResult
  /** With every element of the story that it's about. */
  violation: Violation
}

/**
 * Lists the accessibility problems that are already part of the project. A story breaks a rule once, however many of its
 * elements and modes do. A new problem on another branch isn't open yet, because its review can still stop it.
 */
export function findOpenViolations(run: RunRecord, results: readonly StoryResult[] = run.results): OpenViolation[] {
  const found = new Map<string, OpenViolation>()

  for (const result of results) {
    const { outcome, decisions, storyId } = result

    if (outcome.status !== "captured" || outcome.accessibility.status !== "checked") {
      continue
    }

    for (const violation of outcome.accessibility.violations) {
      const key = `${storyId} ${violation.rule}`

      if (!found.has(key) && (!violation.isNew || decisions.violations === "accepted" || isOnMain(run))) {
        found.set(key, { result, violation })
      }
    }
  }

  return [...found.values()]
}

/** The same for a settled story, where every problem was there before. */
export const countSettled = (story: readonly StoryResult[]): number =>
  new Set(
    story.flatMap(({ outcome }) =>
      outcome.status === "captured" && outcome.accessibility.status === "checked"
        ? outcome.accessibility.violations.map(({ rule }) => rule)
        : []
    )
  ).size

export function countOpenIssues(run: RunRecord, results: readonly StoryResult[] = run.results): number {
  return findOpenViolations(run, results).length
}
