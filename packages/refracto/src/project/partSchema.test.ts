import { isPlainObject } from "es-toolkit"
import { expect, it } from "vite-plus/test"
import { z } from "zod"
import type { StoryOutcome, StoryResult, VisualResult } from "../contracts/runRecord.ts"
import type { TestRecord } from "../contracts/testRecord.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { hashBytes } from "../hash.ts"
import { partSchema } from "./partSchema.ts"

const image = hashBytes("image")
const baseline = hashBytes("baseline")
const diffImage = hashBytes("difference")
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

const ignored = { areas: [[10, 20, 30, 40]], image: hashBytes("without") } as const
const passes = { "button-name": 6 }

const test: TestRecord = {
  durationMs: 5020,
  renderMs: 12,
  steps: [
    { name: "Open the dialog", status: "failed", durationMs: 5020 },
    { name: "Expect “Success”", depth: 1, status: "failed", durationMs: 5000 },
    { name: "Reset the form", status: "skipped", durationMs: null }
  ],
  leftOut: 3,
  isUnfinished: true,
  failure: {
    error: "AssertionError",
    expected: "Success",
    received: null,
    stack: ["at play (src/Button.stories.tsx:42)"],
    line: 42
  }
}

const captured = (visual: VisualResult, record = test): StoryOutcome => ({
  status: "captured",
  visual,
  accessibility: { status: "checked", reused: false, strict: false, violations: [violation], passes },
  content: [0, 0, 10, 10],
  ignored,
  test: record
})

const resultOf = (outcome: StoryOutcome): StoryResult =>
  createResult({ baseline: { image: baseline, ignored, violations: { "color-contrast": 1 } }, outcome })

const unchanged = resultOf(captured({ status: "unchanged", image, unstable: false }))

const partOf = <Run>(run: Run) => ({
  part: { index: 1, count: 1 },
  plannedKeys: ["button--primary/default"],
  run,
  captures: null
})

const failure = { reason: "play", message: "No button" } as const

const fullPart = {
  ...partOf({
    ...createRun([
      unchanged,
      { ...unchanged, unchangedSince: "abc" },
      { ...unchanged, isFlaky: true, baseline: { image: baseline, violations: {}, flaky: true } },
      resultOf(captured({ status: "changed", image, baseline, comparison, unstable: true, unstableInRun: "run-0" })),
      resultOf(
        captured({
          status: "new",
          image,
          previous: { environment, image: baseline, ignored, comparison },
          unstable: true
        })
      ),
      resultOf({
        status: "captured",
        visual: { status: "changed", image, baseline, comparison: { status: "unavailable" }, unstable: false },
        accessibility: { status: "failed", message: "axe stopped" },
        content: null
      }),
      {
        ...resultOf({
          status: "failed",
          ...failure,
          image,
          content: null,
          isKnown: true,
          hasEarlierBaseline: true,
          test
        }),
        file: null
      },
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
    externalHosts: ["fonts.example"],
    passedRules: { "button-name": { help: "Buttons must have discernible text", tags: ["wcag2a", "wcag412"] } }
  }),
  captures: {
    commit: "abc",
    settings: "settings",
    environment,
    rendererId: "image-1",
    shared: "shared",
    requestedFiles: [["logo.svg", null]],
    externalAnswers: [["font", { url: "https://fonts.example/a", request: { accept: "*/*" }, hash: "font" }]],
    stories: [
      [
        "button--primary/default",
        {
          fingerprint: "button",
          image,
          externalAnswers: ["font"],
          content: null,
          ignored,
          accessibility: { status: "checked", reused: false, strict: false, violations: [violation] }
        }
      ]
    ]
  }
}

const tooLong = "a".repeat(3000)
const manySteps = Array.from({ length: 201 }, () => ({ name: "Send", status: "passed" as const, durationMs: 1 }))

const manyRules = Object.fromEntries(
  manySteps.concat(manySteps).map((_step, index) => [`rule-${index}`, { help: "", tags: [] }])
)

const withTest = (changes: Partial<TestRecord>): StoryResult => ({
  ...unchanged,
  outcome: captured({ status: "unchanged", image, unstable: false }, { ...test, ...changes })
})

const withIgnored = <Changes>(changes: Changes) => ({
  ...unchanged,
  outcome: { ...unchanged.outcome, ignored: { ...ignored, ...changes } }
})

it("keeps everything that a run can hold", () => {
  expect(partSchema.parse(fullPart)).toEqual(fullPart)
})

it("drops fields that only another version of Refracto knows, at every depth", () => {
  // In these, each name is the project's own, such as the ID of a rule. So another one isn't an unknown field.
  const lists = new Set([
    "modes",
    "globals",
    "violations",
    "acceptedViolations",
    "passes",
    "passedRules",
    "requestedFiles",
    "externalAnswers",
    "stories"
  ])

  const newerPart: unknown = JSON.parse(JSON.stringify(fullPart), (key: string, value: z.util.JSONType) =>
    !Array.isArray(value) && isPlainObject(value) && !lists.has(key)
      ? { ...value, fromNewerVersion: { approved: true } }
      : value
  )

  expect(JSON.stringify(newerPart).match(/fromNewerVersion/g)?.length).toBeGreaterThan(40)
  expect(partSchema.parse(newerPart)).toEqual(fullPart)
})

it.each<[string, object, string]>([
  ["a review", { review: { reviewer: null, submittedAt: "", note: "" } }, "review"],
  ["a pull request", { pullRequest: { number: 1, url: "https://example.com" } }, "pullRequest"],
  ["an early approval", { earlyApprovals: [{ reviewer: null, submittedAt: "", note: "" }] }, "earlyApprovals"],
  ["an approval", { results: [{ ...unchanged, decisions: { image: "accepted", violations: null } }] }, "decisions"],
  ["sizes that nobody measured", { pictureSizes: { [image]: [1280, 800] } }, "pictureSizes"],
  ["pictures that nobody looked for", { missingPictures: [image] }, "missingPictures"],
  ["a run of named stories", { onlyStories: ["button"] }, "named stories only"],
  [
    "a reason to ignore an issue",
    { results: [{ ...unchanged, ignoreReasons: { "color-contrast": "" } }] },
    "ignoreReasons"
  ],
  ["an approval that waits", { results: [{ ...unchanged, heldApprovals: ["image"] }] }, "heldApprovals"],
  [
    "an approval of a failure",
    { results: [{ ...unchanged, decisions: { image: null, violations: null, failure: "accepted" } }] },
    "hold approvals"
  ],
  ["a status that it doesn't know", { results: [{ ...unchanged, outcome: { status: "skipped" } }] }, "outcome"],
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
  ],
  ["more steps than Refracto keeps", { results: [withTest({ steps: manySteps })] }, "steps"],
  ["a step with a longer name", { results: [withTest({ steps: [{ ...manySteps[0]!, name: tooLong }] })] }, "name"],
  ["a longer value", { results: [withTest({ failure: { ...test.failure!, received: tooLong } })] }, "received"],
  ["a longer stack", { results: [withTest({ failure: { ...test.failure!, stack: [tooLong] } })] }, "stack"],
  ["a line that isn’t one", { results: [withTest({ failure: { ...test.failure!, line: 0.5 } })] }, "line"],
  ["a file path instead of the image to compare", { results: [withIgnored({ image: "../a" })] }, "name of an image"],
  [
    "more ignored areas than Refracto keeps",
    { results: [withIgnored({ areas: Array(101).fill([0, 0, 1, 1]) })] },
    "areas"
  ],
  ["an ignored area outside the image", { results: [withIgnored({ areas: [[-1, 0, 1, 1]] })] }, "areas"],
  ["an ignored area that isn’t whole pixels", { results: [withIgnored({ areas: [[0.5, 0, 1, 1]] })] }, "areas"],
  ["an ignored area without an end", { results: [withIgnored({ areas: [[0, 0, 1, 1e300]] })] }, "areas"],
  [
    "a baseline with an ignored area without an end",
    { results: [{ ...unchanged, baseline: { image, violations: {}, ignored: { image, areas: [[0, 0, 1e300, 1]] } } }] },
    "areas"
  ],
  ["more rules than there are", { passedRules: manyRules }, "too many rules"],
  ["a rule with a name that every object has", { passedRules: { constructor: { help: "", tags: [] } } }, "reserved"]
])("refuses %s", (_name, changes, problem) => {
  const { error } = partSchema.safeParse(partOf({ ...createRun([unchanged]), ...changes }))

  expect(error?.message).toContain(problem)
})
