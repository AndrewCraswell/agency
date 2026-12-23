import { describe, expect, it } from "vitest"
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
        advice: "Contrast is 2 and needs 4.5.",
        isNew: true,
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

  it("counts a new issue as accepted once that is decided for every mode that has it", () => {
    const inMode = (mode: string, violations: "accepted" | null) => ({
      ...createCheck(mode, {
        status: "checked",
        reused: false,
        strict: false,
        violations: [{ ...contrast, isNew: true }]
      }),
      decisions: { image: null, violations }
    })

    expect(describeIssues([light, inMode("dark", "accepted")])).toMatchObject([{ isNew: true, isAccepted: true }])
    expect(describeIssues([inMode("dark", "accepted"), inMode("phone", null)])).toMatchObject([{ isAccepted: false }])
  })

  it("reports a check that failed as an issue nobody can accept", () => {
    const failed = createCheck("dark", { status: "failed", message: "The page crashed" })

    expect(describeIssues([failed])).toMatchObject([{ isNew: true, canAccept: false, advice: "The page crashed" }])
  })
})
