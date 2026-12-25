import axe from "axe-core"
import { describe, expect, it } from "vite-plus/test"
import { describePassedRule, describeRule } from "./rules.ts"

const LONGEST_TITLE = 36

describe("naming a rule", () => {
  it("doesn’t say that a hidden element has no name", () => {
    const { kind, affects } = describeRule({ rule: "aria-hidden-focus", help: "" })

    expect(kind).toBe("other")
    expect(affects).toMatch(/Nothing tells them where they are/)
  })

  it("gives every rule about a missing name words short enough for a card", () => {
    const rules = axe.getRules().filter(({ ruleId }) => ruleId.endsWith("-name") && ruleId !== "table-duplicate-name")
    const titles = rules.map(({ ruleId, help }) => describeRule({ rule: ruleId, help }))

    expect(titles.filter(({ title, kind }) => kind !== "speech" || title.length > LONGEST_TITLE)).toEqual([])
  })

  it("has its own words for what is right wherever it has them for what is wrong", () => {
    const rules = axe.getRules().filter(({ ruleId, help }) => describeRule({ rule: ruleId, help }).title !== help)
    const missing = rules.filter(({ ruleId, help }) => describePassedRule({ rule: ruleId, help }) === help)

    expect(rules.length).toBeGreaterThan(40)
    expect(missing.map(({ ruleId }) => ruleId)).toEqual([])
  })
})
