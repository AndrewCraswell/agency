import type { RunRecord } from "../../contracts/runRecord.ts"
import type { PassedRule } from "../model.ts"
import { readStandard } from "./describeIssues.ts"
import { describePassedRule } from "./rules.ts"

/** Says what each rule that passed in a run makes sure of, by its ID. Many stories pass the same ones. */
export function describePassedRules({ passedRules = {} }: RunRecord): Record<string, PassedRule> {
  return Object.fromEntries(
    Object.entries(passedRules).map(([rule, { help, tags }]) => [
      rule,
      { title: describePassedRule({ rule, help }), ...readStandard(tags) }
    ])
  )
}
