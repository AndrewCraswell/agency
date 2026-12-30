import type { RunRecord, StoryResult, Violation } from "../../contracts/runRecord.ts"
import { isOnMain } from "../../engine/mainBranch.ts"

export interface OpenViolation {
  /** The mode it was found in first. */
  result: StoryResult
  /** With every element of the story that it's about. */
  violation: Violation
}

/** Picks the run that shows the project as it is now: the newest on the main branch, or else the newest of all. */
export function findMainRun<Run extends Pick<RunRecord, "branch">>(runs: readonly Run[]): Run | undefined {
  return runs.find(isOnMain) ?? runs[0]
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

export function countOpenIssues(run: RunRecord, results: readonly StoryResult[] = run.results): number {
  return findOpenViolations(run, results).length
}
