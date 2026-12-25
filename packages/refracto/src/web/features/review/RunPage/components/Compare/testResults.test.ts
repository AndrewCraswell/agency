import { expect, it } from "vite-plus/test"
import { countSteps, findFailedStep } from "./testResults.ts"

const step = (label: string, status: "passed" | "failed" | "skipped", depth = 0) => ({
  label,
  status,
  depth,
  durationMs: null
})

const steps = [
  step("Open the dialog", "failed"),
  step("Click “Name”", "passed", 1),
  step("Look for the button", "failed", 1),
  step("Close it", "skipped", 1),
  step("Reset the form", "skipped")
]

it("blames the innermost step, because those around it failed with it", () => {
  expect(findFailedStep(steps)?.label).toBe("Look for the button")
  expect(findFailedStep([step("Click “Name”", "passed")])).toBeNull()
})

it("counts the render and the steps that were too many to keep as passed", () => {
  const details = { durationMs: 100, renderMs: 12, steps, leftOutCount: 40, failure: null }

  expect(countSteps(details)).toEqual({ passed: 42, failed: 2, skipped: 2 })
  expect(countSteps({ ...details, renderMs: null, leftOutCount: 0 })).toMatchObject({ passed: 1 })
})
