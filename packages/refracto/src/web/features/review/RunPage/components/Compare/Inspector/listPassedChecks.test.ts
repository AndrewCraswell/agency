import { expect, it } from "vite-plus/test"
import { listPassedChecks } from "./listPassedChecks.ts"

const rules = {
  "button-name": { title: "Buttons have a name", criterion: "4.1.2", level: "A" },
  "aria-allowed-attr": { title: "ARIA attributes fit the element’s role", criterion: "4.1.2", level: "A" }
}

it("lists the rules by title", () => {
  expect(listPassedChecks(rules, { "button-name": 2, "aria-allowed-attr": 6 })).toMatchObject([
    { rule: "aria-allowed-attr", title: "ARIA attributes fit the element’s role", elementCount: 6 },
    { rule: "button-name", title: "Buttons have a name", standard: { criterion: "4.1.2", level: "A" }, elementCount: 2 }
  ])
})

it("names a rule that a story brings itself by its ID", () => {
  expect(listPassedChecks(rules, { "own-rule": 1 })).toEqual([
    { rule: "own-rule", title: "own-rule", standard: null, elementCount: 1 }
  ])
})

it("doesn’t say that nothing passed when it isn’t known", () => {
  expect(listPassedChecks(rules, null)).toBeNull()
  expect(listPassedChecks(rules, {})).toEqual([])
})
