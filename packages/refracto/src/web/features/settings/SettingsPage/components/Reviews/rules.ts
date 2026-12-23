import type { ReviewRule, RuleCondition } from "../../../../../../review/model.ts"

/** When a rule applies, from the most to the fewest runs. */
export const ruleConditions: readonly { condition: RuleCondition; label: string }[] = [
  { condition: "always", label: "Every run" },
  { condition: "look", label: "Text or colors change" },
  { condition: "new", label: "Stories are new" },
  { condition: "issues", label: "New accessibility issues" },
  { condition: "many", label: "More than 50 stories change" }
]

export function labelCondition(condition: RuleCondition): string {
  return ruleConditions.find((entry) => entry.condition === condition)?.label ?? condition
}

/** Names whom a rule asks. */
export function nameReviewer({ reviewer }: ReviewRule): string {
  switch (reviewer.kind) {
    case "owners":
      return "Owners of what changed"
    case "added":
      return "People added by hand"
    case "group":
      return reviewer.group.name
    case "person":
      return reviewer.person.name
  }
}
