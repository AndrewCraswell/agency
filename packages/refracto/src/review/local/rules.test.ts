import axe from "axe-core"
import { describe, expect, it } from "vitest"
import { describeRule } from "./rules.ts"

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
})
