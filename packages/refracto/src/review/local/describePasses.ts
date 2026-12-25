import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { PassedCheck } from "../model.ts"
import { readStandard } from "./describeIssues.ts"
import { describePassedRule } from "./rules.ts"

/**
 * Lists the accessibility checks that a story passes in every mode that has them, by title. Returns null when no mode has
 * a list, such as when the checks are off or an older Refracto made the run.
 */
export function describePasses(run: RunRecord, results: readonly StoryResult[]): PassedCheck[] | null {
  const checks = results.flatMap(({ outcome }) =>
    outcome.status === "captured" && outcome.accessibility.status === "checked" ? [outcome.accessibility] : []
  )

  const lists = checks.flatMap(({ passes }) => (passes ? [passes] : []))

  if (lists.length === 0) {
    return null
  }

  const broken = new Set(checks.flatMap(({ violations }) => violations.map(({ rule }) => rule)))
  const counts = new Map<string, number>()

  for (const [rule, count] of lists.flatMap((passes) => Object.entries(passes))) {
    if (!broken.has(rule)) {
      counts.set(rule, Math.max(count, counts.get(rule) ?? 0))
    }
  }

  return [...counts]
    .map(([rule, elementCount]) => {
      const { help, tags } = run.passedRules?.[rule] ?? { help: rule, tags: [] }

      return { rule, title: describePassedRule({ rule, help }), ...readStandard(tags), elementCount }
    })
    .toSorted((a, b) => a.title.localeCompare(b.title, "en"))
}
