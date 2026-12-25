import { describe, expect, it } from "vite-plus/test"
import type { AccessibilityResult, StoryResult } from "../../contracts/runRecord.ts"
import { contrast, createResult } from "../../fixtures/results.ts"
import { describeIssues } from "./describeIssues.ts"

function createCheck(mode: string, accessibility: AccessibilityResult): StoryResult {
  return createResult({
    mode,
    outcome: {
      status: "captured",
      visual: { status: "unchanged", image: "old", unstable: false },
      accessibility,
      content: null
    }
  })
}

const light = createCheck("light", {
  status: "checked",
  reused: false,
  strict: false,
  violations: [{ ...contrast, isNew: false }]
})

describe("listing a story’s issues", () => {
  it("counts a rule once and points at every element that breaks it", () => {
    const dark = createCheck("dark", {
      status: "checked",
      reused: false,
      strict: false,
      violations: [
        {
          ...contrast,
          isNew: true,
          elements: [{ target: "a", html: "<a>", message: "", box: [5, 5, 20, 20], contrast: null }]
        }
      ]
    })

    expect(describeIssues([light, dark])).toMatchObject([
      {
        id: "color-contrast",
        number: 1,
        title: "Text is too faint",
        element: "h1, p, a",
        standard: { criterion: "1.4.3", level: "AA" },
        helpUrl: "https://example.com/color-contrast",
        advice: "Contrast is 2 and needs 4.5.",
        states: { light: "known", dark: "new" },
        boxes: {
          light: [
            [0, 0, 100, 40],
            [0, 40, 100, 20]
          ],
          dark: [[5, 5, 20, 20]]
        }
      }
    ])
  })

  it("puts new issues first, and keeps axe’s words for a rule it has no name for", () => {
    const other = createCheck("dark", {
      status: "checked",
      reused: false,
      strict: false,
      violations: [{ ...contrast, rule: "skip-link", help: "The target should exist", isNew: true }]
    })

    expect(describeIssues([light, other]).map(({ title, number }) => [number, title])).toEqual([
      [1, "The target should exist"],
      [2, "Text is too faint"]
    ])
  })

  it("says for each mode whether an issue is new, ignored, or was there before", () => {
    const inMode = (mode: string, violations: "accepted" | null) => ({
      ...createCheck(mode, {
        status: "checked",
        reused: false,
        strict: false,
        violations: [{ ...contrast, isNew: true }]
      }),
      decisions: { image: null, violations }
    })

    expect(describeIssues([light, inMode("dark", "accepted"), inMode("phone", null)])).toMatchObject([
      { states: { light: "known", dark: "ignored", phone: "new" } }
    ])
  })

  it("keeps the reason of each mode where an issue is ignored", () => {
    const inMode = (mode: string, edit: Partial<StoryResult>) => ({
      ...createCheck(mode, {
        status: "checked",
        reused: false,
        strict: false,
        violations: [{ ...contrast, isNew: true }]
      }),
      ...edit
    })

    const ignored = { image: null, violations: "accepted" } as const

    const results = [
      light,
      inMode("dark", {
        decisions: ignored,
        ignoreReasons: { "color-contrast": "Fix is planned", list: "Not this one" }
      }),
      inMode("phone", { decisions: ignored, ignoreReasons: { "color-contrast": "Not a real issue" } }),
      // Someone ignored it before runs had reasons.
      inMode("tablet", { decisions: ignored })
    ]

    expect(describeIssues(results).map(({ reasons }) => reasons)).toEqual([
      { dark: "Fix is planned", phone: "Not a real issue" }
    ])
  })

  it("reports a check that failed as an issue nobody can accept", () => {
    const failed = createCheck("dark", { status: "failed", message: "The page crashed" })

    expect(describeIssues([failed])).toMatchObject([
      { states: { dark: "new" }, canAccept: false, element: null, advice: "The page crashed\nRun Refracto again." }
    ])
  })
})
