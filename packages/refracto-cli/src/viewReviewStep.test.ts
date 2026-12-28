import type { StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { contrast, createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { expect, it } from "vite-plus/test"
import { viewStep } from "./viewReviewStep.ts"

const label: Violation = {
  ...contrast,
  rule: "label",
  elements: [{ target: "input", html: "<input>", message: "Has no label.", box: [5, 900, 50, 20], contrast: null }]
}

function storyWithIssues(mode: string, violations: readonly Violation[]): StoryResult {
  return createResult({
    key: `form/${mode}`,
    storyId: "form",
    mode,
    outcome: {
      status: "captured",
      content: null,
      visual: { status: "unchanged", image: "old", unstable: false },
      accessibility: {
        status: "checked",
        reused: false,
        strict: false,
        violations: violations.map((violation) => ({ ...violation, isNew: true }))
      }
    }
  })
}

it("outlines only what is in the picture, and says which mode has the other issues", async () => {
  const moved: Violation = {
    ...contrast,
    elements: [{ ...contrast.elements[0]!, target: "h2", box: [0, 700, 10, 10] }]
  }

  const results = [storyWithIssues("desktop", [contrast]), storyWithIssues("phone", [moved, label])]
  const blobs = { name: "nothing", read: async () => null, write: async () => undefined }
  const step = await viewStep(createRun(results), { part: "violations", results }, blobs)

  expect(step).toMatchObject({
    issues: [
      { rule: "color-contrast", elements: 3, boxes: contrast.elements.map(({ box }) => box), onlyIn: null },
      { rule: "label", elements: 1, boxes: [], onlyIn: "phone" }
    ]
  })
})
