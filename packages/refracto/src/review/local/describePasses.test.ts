import { expect, it } from "vite-plus/test"
import type { AccessibilityResult } from "../../contracts/runRecord.ts"
import { contrast, createResult, createRun } from "../../fixtures/results.ts"
import { describePasses } from "./describePasses.ts"

const checked = (
  passes?: Record<string, number>,
  violations = [{ ...contrast, isNew: true }]
): AccessibilityResult => ({
  status: "checked",
  reused: false,
  strict: false,
  violations,
  passes
})

const inMode = (mode: string, accessibility: AccessibilityResult) =>
  createResult({
    mode,
    outcome: { status: "captured", visual: { status: "new", image: "a", previous: null }, accessibility, content: null }
  })

const run = {
  ...createRun([]),
  passedRules: {
    "button-name": { help: "Buttons must have discernible text", tags: ["cat.name-role-value", "wcag2a", "wcag412"] },
    "aria-allowed-role": { help: "ARIA role should be appropriate for the element", tags: ["best-practice"] },
    "server-side-image-map": { help: "Server-side image maps must not be used", tags: ["wcag2a", "wcag211"] }
  }
}

it("lists the rules by title, with the WCAG criterion, the level, and the most elements of any mode", () => {
  const results = [
    inMode("light", checked({ "button-name": 2, "aria-allowed-role": 1, "server-side-image-map": 1 }, [])),
    inMode("dark", checked({ "button-name": 6 }, []))
  ]

  expect(describePasses(run, results)).toEqual([
    { rule: "button-name", title: "Buttons have a name", criterion: "4.1.2", level: "A", elementCount: 6 },
    { rule: "aria-allowed-role", title: "Roles fit their elements", criterion: null, level: null, elementCount: 1 },
    {
      rule: "server-side-image-map",
      title: "Server-side image maps must not be used",
      criterion: "2.1.1",
      level: "A",
      elementCount: 1
    }
  ])
})

it("leaves out a rule that another mode breaks", () => {
  const results = [inMode("light", checked({ "color-contrast": 3 }, [])), inMode("dark", checked({}))]

  expect(describePasses(run, results)).toEqual([])
})

it("names a rule that a story brings itself by its ID", () => {
  expect(describePasses(run, [inMode("light", checked({ "own-rule": 1 }))])).toMatchObject([
    { rule: "own-rule", title: "own-rule", criterion: null }
  ])
})

it("doesn’t say that nothing passed when it isn’t known", () => {
  expect(describePasses(run, [inMode("light", checked())])).toBeNull()
  expect(describePasses(run, [inMode("light", { status: "off" })])).toBeNull()
})
