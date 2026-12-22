import { describe, expect, it } from "vitest"
import type { AccessibilityResult, StoryOutcome, VisualResult } from "../contracts/runRecord.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { markNewViolations } from "./accessibility.ts"
import { applyDecisions, type ReviewDecision } from "./decisions.ts"
import { summarizeRun } from "./gate.ts"

const key = "button--primary/default"
const unchanged: VisualResult = { status: "unchanged", image: "old", unstable: false }
const changed: VisualResult = {
  status: "changed",
  image: "new",
  baseline: "old",
  comparison: { status: "unavailable" },
  unstable: false
}
const added: VisualResult = { status: "new", image: "new", previous: null }

function captured(
  visual: VisualResult,
  accepted: Record<string, number> = {},
  strict = false
): Extract<StoryOutcome, { status: "captured" }> {
  const accessibility: AccessibilityResult = {
    status: "checked",
    reused: false,
    strict,
    violations: markNewViolations([contrast], accepted)
  }

  return { status: "captured", visual, accessibility }
}

const accept = (part: ReviewDecision["part"]): ReviewDecision => ({ key, part, decision: "accepted" })

describe("accepting results", () => {
  it("updates the image without accepting a new violation", () => {
    const { run, changes } = applyDecisions(createRun([createResult({ outcome: captured(changed) })]), [
      accept("image")
    ])

    expect(changes).toEqual([{ key, from: { image: "old", violations: {} }, to: { image: "new", violations: {} } }])
    expect(summarizeRun(run).passed).toBe(false)
  })

  it("passes once the image and the violations are both accepted, one after the other", () => {
    const first = applyDecisions(createRun([createResult({ outcome: captured(changed) })]), [accept("image")])
    const second = applyDecisions(first.run, [accept("violations")])

    expect(second.changes).toEqual([
      { key, from: { image: "new", violations: {} }, to: { image: "new", violations: { "color-contrast": 2 } } }
    ])
    expect(summarizeRun(second.run).passed).toBe(true)
  })

  it("restores the old baseline when an accepted image is then rejected", () => {
    const first = applyDecisions(createRun([createResult({ outcome: captured(changed) })]), [accept("image")])
    const second = applyDecisions(first.run, [{ key, part: "image", decision: "rejected" }])

    expect(second.changes[0]?.to).toEqual({ image: "old", violations: {} })
  })

  it("deletes the baseline of a removed story", () => {
    const { run, changes } = applyDecisions(createRun([createResult({ outcome: { status: "removed" } })]), [
      accept("image")
    ])

    expect(changes).toEqual([{ key, from: { image: "old", violations: {} }, to: null }])
    expect(summarizeRun(run).passed).toBe(true)
  })

  it("keeps violations accepted in the previous environment when a story moves to a new one", () => {
    const acceptedViolations = { "color-contrast": 2 }
    const result = createResult({ baseline: null, acceptedViolations, outcome: captured(added, acceptedViolations) })
    const { run, changes } = applyDecisions(createRun([result]), [accept("image")])

    expect(changes).toEqual([{ key, from: null, to: { image: "new", violations: { "color-contrast": 2 } } }])
    expect(summarizeRun(run).passed).toBe(true)
  })

  it("keeps those violations when the image is accepted in a run without accessibility checks", () => {
    const outcome: StoryOutcome = { status: "captured", visual: added, accessibility: { status: "off" } }
    const result = createResult({ baseline: null, acceptedViolations: { "color-contrast": 2 }, outcome })
    const { changes } = applyDecisions(createRun([result]), [accept("image")])

    expect(changes[0]?.to).toEqual({ image: "new", violations: { "color-contrast": 2 } })
  })

  it("ignores decisions that nobody can make", () => {
    const failed = createResult({ outcome: { status: "failed", reason: "play", message: "No button." } })
    const strict = createResult({ key: "strict/default", outcome: captured(unchanged, {}, true) })
    const { run, changes } = applyDecisions(createRun([failed, strict]), [
      accept("image"),
      { key: "strict/default", part: "violations", decision: "accepted" }
    ])

    expect(changes).toEqual([])
    expect(summarizeRun(run)).toMatchObject({ passed: false, failed: 1, accessibilityFailures: 1 })
  })
})

describe("the merge gate", () => {
  it.each([
    ["an unchanged story", captured(unchanged, { "color-contrast": 2 }), true],
    ["fewer failing elements than accepted", captured(unchanged, { "color-contrast": 5 }), true],
    ["more failing elements than accepted", captured(unchanged, { "color-contrast": 1 }), false],
    ["a rule that never failed before", captured(unchanged), false],
    ["an accepted violation in a strict story", captured(unchanged, { "color-contrast": 2 }, true), false],
    ["a changed image", captured(changed, { "color-contrast": 2 }), false],
    ["a new story", captured(added, { "color-contrast": 2 }), false],
    ["a removed story", { status: "removed" }, false],
    ["a story that failed", { status: "failed", reason: "render", message: "" }, false]
  ] satisfies [string, StoryOutcome, boolean][])("handles %s", (_name, outcome, passed) => {
    expect(summarizeRun(createRun([createResult({ outcome })])).passed).toBe(passed)
  })
})
