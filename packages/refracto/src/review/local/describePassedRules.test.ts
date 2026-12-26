import { expect, it } from "vite-plus/test"
import { createRun } from "../../fixtures/results.ts"
import { describePassedRules } from "./describePassedRules.ts"

it("says what each rule makes sure of, with the WCAG criterion and the level", () => {
  const passedRules = {
    "button-name": { help: "Buttons must have discernible text", tags: ["cat.name-role-value", "wcag2a", "wcag412"] },
    "aria-allowed-role": { help: "ARIA role should be appropriate for the element", tags: ["best-practice"] },
    "server-side-image-map": { help: "Server-side image maps must not be used", tags: ["wcag2a", "wcag211"] }
  }

  expect(describePassedRules({ ...createRun([]), passedRules })).toEqual({
    "button-name": { title: "Buttons have a name", criterion: "4.1.2", level: "A" },
    "aria-allowed-role": { title: "Roles fit their elements", criterion: null, level: null },
    "server-side-image-map": { title: "Server-side image maps must not be used", criterion: "2.1.1", level: "A" }
  })
})

it("knows no rules in a run from before Refracto kept them", () => {
  expect(describePassedRules(createRun([]))).toEqual({})
})
