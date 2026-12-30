import { expect, it } from "vite-plus/test"
import type { AccessibilityResult, StoryResult, VisualResult } from "./contracts/runRecord.ts"
import { canRecordFailure } from "./engine/decisions.ts"
import { canReview, isSetAside, passes } from "./engine/gate.ts"
import { createResult } from "./fixtures/results.ts"
import { isSettled } from "./settledStories.ts"

const issue = { rule: "color-contrast", impact: "serious", help: "", helpUrl: "", tags: [], elements: [] }

const checked = (isNew: boolean, strict = false): AccessibilityResult => ({
  status: "checked",
  reused: false,
  strict,
  violations: [{ ...issue, isNew }]
})

const unchanged: VisualResult = { status: "unchanged", image: "a", unstable: false }

const captured = (visual: VisualResult, accessibility: AccessibilityResult): Partial<StoryResult> => ({
  outcome: { status: "captured", visual, accessibility, content: null }
})

const failure = { reason: "play", message: "No button" } as const

it.each<[string, Partial<StoryResult>, boolean]>([
  ["looks the same", captured(unchanged, { status: "off" }), true],
  ["has only known issues", captured(unchanged, checked(false)), true],
  ["is flaky, but looks the same", { ...captured(unchanged, checked(false)), isFlaky: true }, true],
  ["has a new issue", captured(unchanged, checked(true)), false],
  ["allows no issues", captured(unchanged, checked(false, true)), false],
  ["couldn't be checked", captured(unchanged, { status: "failed", message: "" }), false],
  ["is new", captured({ status: "new", image: "a", previous: null }, { status: "off" }), false],
  ["was removed", { outcome: { status: "removed" } }, false],
  ["fails as before", { outcome: { status: "failed", ...failure, image: null, content: null, isKnown: true } }, false],
  [
    "works again",
    { ...captured(unchanged, { status: "off" }), baseline: { image: "a", violations: {}, failure } },
    false
  ]
])("knows whether anyone can decide about a story that %s", (_name, change, expected) => {
  const result = createResult(change)

  const isDecidable =
    canReview(result, "image") ||
    canReview(result, "violations") ||
    canRecordFailure(result) ||
    isSetAside(result) ||
    !passes(result)

  expect(isSettled([result])).toBe(expected)
  expect(isDecidable).toBe(!expected)
})

it("needs every mode of a story, and looks for captures that disagreed", () => {
  const same = createResult(captured(unchanged, { status: "off" }))
  const unstable = createResult(captured({ ...unchanged, unstable: true }, { status: "off" }))
  const changed = createResult({ outcome: { status: "removed" } })

  expect(isSettled([same, same])).toBe(true)
  expect(isSettled([same, changed])).toBe(false)
  expect(isSettled([same, unstable])).toBe(false)
})
