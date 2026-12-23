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
  const size = { totalPixels: 1000, sizeChanged: false, areas: [], diffImage: "c" }
  const comparison = { status: "different", differentPixels, ...size } as const

  return captured({ status: "changed", image: "a", baseline: "b", unstable: false, comparison }, violations)
}

it("lists the stories to review, the most urgent and the largest change first", () => {
  const accepted = story("accepted", changed(900))
  const run = createRun([
    story("new", captured({ status: "new", image: "a", previous: null, unstable: true })),
    story("small", changed(1)),
    story("large", changed(20)),
    story("large", changed(250, [{ ...contrast, isNew: true }]), "dark"),
    story("failed", { status: "failed", reason: "play", message: "No button", image: null, content: null }),
    story("removed", { status: "removed" }),
    { ...accepted, decisions: { ...accepted.decisions, image: "accepted" } },
    story("calm")
  ])

  expect(summarizeRun(run).toReview).toMatchObject([
    { storyId: "failed", reasons: ["failed"], difference: null, unstable: false },
    { storyId: "large", reasons: ["changed", "accessibility"], difference: 0.25, unstable: false },
    { storyId: "small", reasons: ["changed"], difference: 0.001, unstable: false },
    { storyId: "new", reasons: ["new"], difference: null, unstable: true },
    { storyId: "removed", reasons: ["removed"], difference: null, unstable: false }
  ])
})
