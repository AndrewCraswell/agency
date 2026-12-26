import type { RunDetails, Shot, Standard } from "../../../../../../../review/model.ts"

/** A rule that nothing in a screenshot breaks. */
export interface PassedCheck {
  rule: string
  title: string
  /** Null for a rule that a story brings itself, because the run doesn't say what it checks. */
  standard: Standard | null
  elementCount: number
}

/** Lists the rules that a screenshot passes, by title. Returns null when that isn't known. */
export function listPassedChecks(rules: RunDetails["rules"], passed: Shot["passedRules"]): PassedCheck[] | null {
  if (!passed) {
    return null
  }

  return Object.entries(passed)
    .map(([rule, elementCount]) => {
      const known = rules[rule]

      return { rule, title: known?.title ?? rule, standard: known ?? null, elementCount }
    })
    .toSorted((a, b) => a.title.localeCompare(b.title, "en"))
}
