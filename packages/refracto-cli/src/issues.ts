import { CommandError } from "@better-apps/refracto/commandError"
import type { StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import type { ReviewDecision } from "@better-apps/refracto/engine/decisions"
import { listNewViolations } from "@better-apps/refracto/engine/gate"
import { plural } from "@better-apps/refracto/plural"
import { uniqBy } from "es-toolkit"

/** Lists what is new in a story. */
export function listNewIssues(results: readonly StoryResult[]): Violation[] {
  return joinIssues(results, listNewViolations)
}

/** Joins the issues of a story. A rule is one issue, however many of the story's modes and elements break it. */
export function joinIssues(
  results: readonly StoryResult[],
  listIssues: (result: StoryResult) => Violation[]
): Violation[] {
  const byRule = Map.groupBy(results.flatMap(listIssues), ({ rule }) => rule)

  return [...byRule.values()].map((violations) => ({
    ...violations[0]!,
    elements: uniqBy(
      violations.flatMap(({ elements }) => elements),
      ({ target }) => target
    )
  }))
}

/** Lists the issues that keep a story from passing: the new ones, or all of them in a story that allows none. */
export function listBlockingIssues({ outcome }: StoryResult): Violation[] {
  if (outcome.status !== "captured" || outcome.accessibility.status !== "checked") {
    return []
  }

  const { strict, violations } = outcome.accessibility

  return violations.filter(({ isNew }) => isNew || strict)
}

/** Counts the new issues of any number of stories, such as "2 issues in 1 story". */
export function countNewIssues(results: readonly StoryResult[]): string {
  const stories = [...Map.groupBy(results, ({ storyId }) => storyId).values()]
  const count = stories.reduce((total, modes) => total + listNewIssues(modes).length, 0)

  return `${plural(count, "issue")} in ${plural(stories.length, "story", "stories")}`
}

/**
 * Fails unless these rules are all that is new. The new issues of a story are decided together, so one that nobody meant
 * would otherwise be ignored with the others.
 */
export function checkRules(results: readonly StoryResult[], rules: readonly string[]): void {
  const found = [...Map.groupBy(results, ({ storyId }) => storyId)].flatMap(([story, modes]) =>
    listNewIssues(modes).map(({ rule }) => ({ story, rule }))
  )

  const missing = rules.find((rule) => !found.some((issue) => issue.rule === rule))

  if (missing !== undefined) {
    throw new CommandError(`There is no new issue with the rule ${missing}.`, { code: "invalidOption" })
  }

  const other = found.find(({ rule }) => !rules.includes(rule))

  if (other) {
    throw new CommandError(
      `${other.story} also has a new issue with the rule ${other.rule}. The new issues of a story are ignored together, so add that rule to --rule, or leave the story out.`,
      { code: "invalidOption" }
    )
  }
}

/** Ignores every new issue in these results for the same reason. */
export function ignoreNewIssues(results: readonly StoryResult[], reason: string): ReviewDecision[] {
  return results.map((result) => ({
    key: result.key,
    part: "violations",
    decision: "accepted",
    reasons: Object.fromEntries(listNewViolations(result).map(({ rule }) => [rule, reason]))
  }))
}

export function rejectNewIssues(results: readonly StoryResult[]): ReviewDecision[] {
  return results.map(({ key }) => ({ key, part: "violations", decision: "rejected" }))
}
