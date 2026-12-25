import { expect, it } from "vite-plus/test"
import type { StoryOutcome, VisualResult } from "../contracts/runRecord.ts"
import { contrast, createResult } from "../fixtures/results.ts"
import { leaveOutDetails, listPassedRules } from "./reviewDetails.ts"

const same: VisualResult = { status: "unchanged", image: "old", unstable: false }
const test = { durationMs: 1, renderMs: 1, steps: [] }

const resultWith = (visual: VisualResult, violations: { isNew: boolean }[] = [], strict = false) => {
  const outcome: StoryOutcome = {
    status: "captured",
    visual,
    accessibility: {
      status: "checked",
      reused: false,
      strict,
      violations: violations.map((changes) => ({ ...contrast, ...changes })),
      passes: { "button-name": 2 }
    },
    content: null,
    test
  }

  return createResult({ outcome })
}

it.each([
  ["a new image", resultWith({ status: "new", image: "new", previous: null })],
  ["an unstable image", resultWith({ ...same, unstable: true })],
  ["a new violation", resultWith(same, [{ isNew: true }])],
  ["a violation that nobody can accept", resultWith(same, [{ isNew: false }], true)],
  [
    "a failure",
    createResult({
      outcome: { status: "failed", reason: "play", message: "", image: null, content: null, isKnown: true, test }
    })
  ]
])("keeps the details of a story with %s", (_name, result) => {
  expect(leaveOutDetails(result)).toBe(result)
})

it("leaves out the details of a story that nobody has to look at", () => {
  const saved = JSON.stringify(leaveOutDetails(resultWith(same, [{ isNew: false }])))

  expect(saved).toContain(contrast.rule)
  expect(saved).not.toMatch(/"(?:test|passes)"/)
})

it("lists each rule once", () => {
  const results = [resultWith(same), resultWith(same), createResult({ outcome: { status: "removed" } })]

  expect([...listPassedRules(results)]).toEqual(["button-name"])
})
