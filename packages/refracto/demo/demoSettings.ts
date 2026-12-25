import type {
  EmailSettings,
  Person,
  ReviewRule,
  ReviewSettings,
  RuleCondition,
  RuleReviewer
} from "../src/review/model.ts"
import type { NewReviewRule, ReviewSource } from "../src/review/source.ts"
import { findGroup, findPerson } from "./demoPeople.ts"

type SettingsActions = Pick<
  ReviewSource,
  | "addReviewRule"
  | "loadEmailSettings"
  | "loadReviewSettings"
  | "removeReviewRule"
  | "saveEmailSettings"
  | "updateReviewRule"
  | "updateReviewSettings"
>

export interface DemoSettings {
  actions: SettingsActions
  neededApprovals: () => number
}

type RuleEntry = readonly [kind: "group" | "person", id: string, condition: RuleCondition, isOptional: boolean]

const fewRules: readonly RuleEntry[] = [
  ["group", "accessibility-crew", "look", false],
  ["person", "elvia", "new", true]
]

/** Enough rules that the lists show only the first ones. */
const manyRules: readonly RuleEntry[] = [
  ...fewRules,
  ["person", "daniela", "look", false],
  ["person", "daniel", "new", false],
  ["person", "danika", "issues", false],
  ["group", "design-systems", "many", false],
  ["group", "contoso-web", "issues", false],
  ["person", "erik", "always", false],
  ["person", "wanda", "look", true]
]

/** The settings of the demo project, and of the person who looks at it. */
export function createDemoSettings(owners: readonly Person[], isCrowded: boolean): DemoSettings {
  let emails: EmailSettings = { topics: ["mention", "review", "outcome"], pace: "now" }
  let reviews: Omit<ReviewSettings, "rules"> = { neededApprovals: 2, reviewerEditors: "team", renewal: "always" }
  let ruleCount = 0

  const ownerRule: ReviewRule = {
    id: "owners",
    reviewer: { kind: "owners", people: owners },
    condition: "always",
    isOptional: false
  }

  const addedRule: ReviewRule = { id: "added", reviewer: { kind: "added" }, condition: "always", isOptional: true }

  const createRule = ({ reviewer, condition, isOptional }: NewReviewRule): ReviewRule => ({
    id: `rule-${++ruleCount}`,
    reviewer: describeReviewer(reviewer),
    condition,
    isOptional
  })

  let rules: readonly ReviewRule[] = [
    ownerRule,
    ...(isCrowded ? manyRules : fewRules).map(([kind, id, condition, isOptional]) =>
      createRule({ reviewer: { kind, id }, condition, isOptional })
    ),
    addedRule
  ]

  return {
    neededApprovals: () => reviews.neededApprovals,
    actions: {
      loadEmailSettings: async () => emails,
      async saveEmailSettings(next) {
        emails = next
      },
      loadReviewSettings: async () => ({ ...reviews, rules }),
      async updateReviewSettings(change) {
        reviews = { ...reviews, ...change }
      },
      async addReviewRule(rule) {
        rules = [...rules.slice(0, -1), createRule(rule), ...rules.slice(-1)]
      },
      async updateReviewRule(id, { reviewer, ...change }) {
        rules = rules.map((rule) =>
          rule.id === id
            ? { ...rule, ...change, reviewer: reviewer ? describeReviewer(reviewer) : rule.reviewer }
            : rule
        )
      },
      async removeReviewRule(id) {
        rules = rules.filter((rule) => rule.id !== id)
      }
    }
  }
}

function describeReviewer({ kind, id }: NewReviewRule["reviewer"]): RuleReviewer {
  return kind === "group" ? { kind, group: findGroup(id) } : { kind, person: findPerson(id) }
}
