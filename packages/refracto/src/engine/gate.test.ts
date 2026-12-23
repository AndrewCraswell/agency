import { expect, it } from "vitest"
import type { StoryOutcome, Violation } from "../contracts/runRecord.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { summarizeRun } from "./gate.ts"

function story(storyId: string, outcome?: StoryOutcome, mode = "default") {
  return createResult({ storyId, key: `${storyId}/${mode}`, mode, ...(outcome && { outcome }) })
}

type FoundViolation = Violation & { isNew: boolean }

function captured(visual: Extract<StoryOutcome, { status: "captured" }>["visual"], violations: FoundViolation[] = []) {
  const accessibility = { status: "checked", reused: false, strict: false, violations } as const

  return { status: "captured", content: null, visual, accessibility } as const
}

function changed(differentPixels: number, violations?: FoundViolation[]) {
  const size = { totalPixels: 1000, sizeChanged: false, areas: [[1, 2, 3, 4]], diffImage: "c" } as const
  const comparison = { status: "different", differentPixels, ...size } as const

  return captured({ status: "changed", image: "a", baseline: "b", unstable: false, comparison }, violations)
}

it("lists the stories to review, the most urgent and the largest change first", () => {
  const accepted = story("accepted", changed(900))
  const run = createRun([
    story("new", captured({ status: "new", image: "a", previous: null, unstable: true })),
    story("small", changed(1)),
    story("large", changed(20)),
    story(
      "inaccessible",
      captured({ status: "unchanged", image: "a", unstable: false }, [{ ...contrast, isNew: true }])
    ),
    story("large", changed(250, [{ ...contrast, isNew: true }]), "dark"),
    story("failed", { status: "failed", reason: "play", message: "No button", image: null, content: null }),
    story("removed", { status: "removed" }),
    { ...accepted, decisions: { ...accepted.decisions, image: "accepted" } },
    story("calm")
  ])

  const comparison = { before: "b", after: "a", areas: [[1, 2, 3, 4]] }
  const boxes = contrast.elements.flatMap(({ box }) => (box ? [box] : []))

  expect(summarizeRun(run).toReview).toMatchObject([
    { storyId: "failed", reasons: ["failed"], difference: null, unstable: false, pictures: null },
    { storyId: "large", reasons: ["changed", "accessibility"], difference: 0.25, pictures: comparison },
    { storyId: "small", reasons: ["changed"], difference: 0.001, pictures: comparison },
    { storyId: "inaccessible", reasons: ["accessibility"], pictures: { before: null, after: "a", areas: boxes } },
    { storyId: "new", reasons: ["new"], unstable: true, pictures: { before: null, after: "a", areas: [] } },
    { storyId: "removed", reasons: ["removed"], difference: null, pictures: null }
  ])
})
