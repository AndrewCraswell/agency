import type { TestDetails, TestStep } from "../../../../../../review/model.ts"

/** Finds the step that stopped a test. When it is inside others, those failed too, so the last one is the cause. */
export function findFailedStep(steps: readonly TestStep[]): TestStep | null {
  return steps.findLast(({ status }) => status === "failed") ?? null
}

/** Counts the rows that the test's steps take, with the render and the steps that were too many to keep. */
export function countSteps({ leftOutCount, renderMs, steps }: TestDetails): Record<TestStep["status"], number> {
  const count = (wanted: TestStep["status"]) => steps.filter(({ status }) => status === wanted).length

  return {
    passed: count("passed") + leftOutCount + (renderMs === null ? 0 : 1),
    failed: count("failed"),
    skipped: count("skipped")
  }
}
