import { expect, it } from "vite-plus/test"
import type { StoryOutcome, Violation } from "../contracts/runRecord.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { gatherSummary, summarizeRun } from "./gate.ts"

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

it("sets a flaky story aside when it changes or fails, but still asks about its new violations", () => {
  const failed = { status: "failed", reason: "play", message: "No button", image: null, content: null } as const

  const stories = [
    story("changes", changed(20)),
    story("fails", failed),
    story("appears", captured({ status: "new", image: "a", previous: null, unstable: false })),
    story("rests"),
    story("breaks-main", { ...failed, isKnown: true })
  ].map((result) => ({ ...result, isFlaky: true }))

  const inaccessible = { ...story("inaccessible", changed(20, [{ ...contrast, isNew: true }])), isFlaky: true }
  const removed = { ...story("removed", { status: "removed" }), isFlaky: true }
  const boxes = contrast.elements.flatMap(({ box }) => (box ? [box] : []))

  expect(summarizeRun(createRun(stories))).toMatchObject({
    passed: true,
    total: 5,
    unchanged: 1,
    changed: 0,
    new: 0,
    failed: 0,
    knownFailures: 1,
    flaky: 3,
    toReview: []
  })
  expect(summarizeRun(createRun([inaccessible, removed]))).toMatchObject({
    passed: false,
    toReview: [
      {
        storyId: "inaccessible",
        reasons: ["accessibility"],
        difference: null,
        unstable: true,
        pictures: { areas: boxes }
      },
      { storyId: "removed", reasons: ["removed"] }
    ]
  })
})

it("counts a flaky story like any other once someone decided on its picture", () => {
  const flaky = { ...story("changes", changed(20)), isFlaky: true }

  const decideOn = (image: "accepted" | "rejected") =>
    summarizeRun(createRun([{ ...flaky, decisions: { image, violations: null } }]))

  expect(decideOn("accepted")).toMatchObject({ passed: true, changed: 1, flaky: 0, toReview: [] })
  expect(decideOn("rejected")).toMatchObject({
    passed: false,
    changed: 1,
    flaky: 0,
    toReview: [{ reasons: ["changed"] }]
  })
})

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

it("counts every story of a large run in slices, but only names the most urgent ones", () => {
  const failed = { status: "failed", reason: "play", message: "No button", image: null, content: null } as const

  const slices = Array.from({ length: 30 }, (_value, index) =>
    createRun([
      story(`changes-${index}`, changed(index + 1)),
      story(`fails-${index}`, failed),
      story(`rests-${index}`, undefined, "dark"),
      story(`rests-${index}`)
    ])
  )

  const summary = gatherSummary({ mostNamed: 20 })
  slices.forEach(summary.add)
  const { toReview, ...counts } = summary.finish()
  const all = summarizeRun(createRun(slices.flatMap(({ results }) => results)))

  expect(counts).toEqual({ ...all, toReview: undefined })
  expect(counts).toMatchObject({ total: 120, stories: 90, storiesToReview: 60, unchanged: 60, changed: 30, failed: 30 })
  // No failure has a picture, and a comment on a pull request shows some.
  expect(toReview).toEqual([...all.toReview.slice(0, 20), ...all.toReview.slice(30, 40)])
  expect(toReview.at(-1)).toMatchObject({ storyId: "changes-20", difference: 0.021 })
})
