import { expect, it } from "vitest"
import type { StoryOutcome, StoryResult, VisualResult } from "../contracts/runRecord.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { hashBytes } from "../hash.ts"
import { partSchema } from "./partSchema.ts"

const [image, baseline, diffImage] = ["image", "baseline", "difference"].map(hashBytes) as [string, string, string]
const { environment } = createRun([])
const comparison = {
  status: "different",
  differentPixels: 4,
  totalPixels: 100,
  sizeChanged: false,
  areas: [[0, 0, 2, 2]],
  diffImage
} as const
const element = {
  ...contrast.elements[0]!,
  contrast: { ratio: 2, required: "4.5:1", foreground: "#aaaaaa", background: "#ffffff" }
}
const violation = { ...contrast, elements: [element, contrast.elements[1]!], isNew: true }

const captured = (visual: VisualResult): StoryOutcome => ({
  status: "captured",
  visual,
  accessibility: { status: "checked", reused: false, strict: false, violations: [violation] },
  content: [0, 0, 10, 10]
})
const resultOf = (outcome: StoryOutcome): StoryResult =>
  createResult({ baseline: { image: baseline, violations: { "color-contrast": 1 } }, outcome })
const unchanged = resultOf(captured({ status: "unchanged", image, unstable: false }))
const partOf = (run: object) => ({
  part: { index: 1, count: 1 },
  plannedKeys: ["button--primary/default"],
  run,
  captures: null
})

it("keeps everything that a run can hold", () => {
  const failure = { reason: "play", message: "No button" } as const
  const part = partOf({
    ...createRun([
      unchanged,
      { ...unchanged, unchangedSince: "abc" },
      { ...unchanged, isFlaky: true, baseline: { image: baseline, violations: {}, flaky: true } },
      resultOf(captured({ status: "changed", image, baseline, comparison, unstable: true, unstableInRun: "run-0" })),
      resultOf(
        captured({ status: "new", image, previous: { environment, image: baseline, comparison }, unstable: true })
      ),
      resultOf({
        status: "captured",
        visual: { status: "changed", image, baseline, comparison: { status: "unavailable" }, unstable: false },
        accessibility: { status: "failed", message: "axe stopped" },
        content: null
      }),
      { ...resultOf({ status: "failed", ...failure, image, content: null, isKnown: true }), file: null },
      createResult({ baseline: { image: null, violations: {}, failure }, outcome: { status: "removed" } })
    ]),
    modes: {
      default: {
        viewport: { width: 1, height: 1 },
        colorScheme: "dark",
        globals: { theme: "dark" },
        accessibility: false
      }
    },
    author: null,
    title: null,
    externalHosts: ["fonts.example"]
  })

  expect(partSchema.parse(part)).toEqual(part)
})

it.each<[string, object, string]>([
  ["a review", { review: { reviewer: null, submittedAt: "", note: "", reasons: {} } }, "review"],
  ["an approval", { results: [{ ...unchanged, decisions: { image: "accepted", violations: null } }] }, "decisions"],
  ["an approval that waits", { results: [{ ...unchanged, heldApprovals: ["image"] }] }, "heldApprovals"],
  [
    "a link that runs code",
    {
      results: [
        {
          ...unchanged,
          outcome: {
            ...unchanged.outcome,
            accessibility: {
              status: "checked",
              reused: false,
              strict: false,
              violations: [{ ...violation, helpUrl: "javascript:alert(1)" }]
            }
          }
        }
      ]
    },
    "helpUrl"
  ],
  ["a host without a name", { unreachableHosts: [null] }, "unreachableHosts"],
  ["a time that isn't one", { startedAt: "yesterday" }, "startedAt"],
  [
    "a file path instead of an image",
    { results: [{ ...unchanged, baseline: { image: "../a", violations: {} } }] },
    "image"
  ],
  ["a file path instead of an environment", { environment: { ...environment, id: "../a" } }, "environment"],
  ["a mode with a name that every object has", { results: [{ ...unchanged, mode: "constructor" }] }, "reserved"],
  [
    "the result of one story under the name of another",
    { results: [{ ...unchanged, storyId: "card" }] },
    "another story"
  ]
])("refuses %s", (_name, changes, problem) => {
  const { error } = partSchema.safeParse(partOf({ ...createRun([unchanged]), ...changes }))

  expect(error?.message).toContain(problem)
})
