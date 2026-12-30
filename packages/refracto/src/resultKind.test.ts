import { expect, it } from "vite-plus/test"
import type { StoryResult } from "./contracts/runRecord.ts"
import { contrast, createResult } from "./fixtures/results.ts"
import { findKind, MISSING, nameKind, toStandIn, type KindContext } from "./resultKind.ts"

const NOTHING_ELSE: KindContext = { isMissing: () => false, own: undefined, before: undefined }
const isMissing = (image: string) => image === MISSING
const environment = { id: "linux-a", os: "linux", browser: "chromium", browserVersion: "151" } as const

const accessible = { status: "checked", reused: false, strict: false, violations: [] } as const
const newIssue = { ...contrast, isNew: true }

const changed = {
  status: "changed",
  image: "new",
  baseline: "old",
  comparison: { status: "unavailable" },
  unstable: false
} as const

const earlier = { environment, image: "old", comparison: { status: "unavailable" } } as const

const RESULTS: readonly (readonly [name: string, overrides: Partial<StoryResult>])[] = [
  ["an unchanged story", {}],
  ["a removed story", { outcome: { status: "removed" } }],
  ["a changed story", { outcome: { status: "captured", visual: changed, accessibility: accessible, content: null } }],
  [
    "a changed story without its approved picture",
    {
      outcome: {
        status: "captured",
        visual: { ...changed, baseline: MISSING },
        accessibility: accessible,
        content: null
      }
    }
  ],
  [
    "a new story",
    {
      baseline: null,
      outcome: {
        status: "captured",
        visual: { status: "new", image: "new", previous: null },
        accessibility: accessible,
        content: null
      }
    }
  ],
  [
    "a story that an earlier environment has a picture of",
    {
      baseline: null,
      outcome: {
        status: "captured",
        visual: { status: "new", image: "new", previous: earlier },
        accessibility: accessible,
        content: null
      }
    }
  ],
  [
    "a story with ignored issues",
    {
      outcome: {
        status: "captured",
        visual: changed,
        accessibility: { ...accessible, violations: [newIssue, { ...newIssue, rule: "label" }] },
        content: null
      },
      decisions: { image: "accepted", violations: "accepted" },
      ignoreReasons: { label: "The label comes later", "color-contrast": "Our brand" }
    }
  ],
  [
    "a story with issues that nobody can ignore",
    {
      outcome: {
        status: "captured",
        visual: changed,
        accessibility: { ...accessible, strict: true, violations: [newIssue] },
        content: null
      }
    }
  ],
  [
    "a flaky story whose test failed",
    { isFlaky: true, outcome: { status: "failed", reason: "play", message: "No", image: null, content: null } }
  ],
  [
    "a story that fails on main",
    {
      baseline: { image: null, violations: {}, failure: { reason: "render", message: "No" } },
      outcome: { status: "failed", reason: "render", message: "No", image: null, content: null, isKnown: true }
    }
  ]
]

it.each(RESULTS)("has a stand-in of the same kind for %s", (_name, overrides) => {
  const kind = findKind(createResult(overrides), { ...NOTHING_ELSE, isMissing })

  expect(findKind(toStandIn(kind), { ...NOTHING_ELSE, isMissing })).toEqual(kind)
})

it("has another kind for each of these results", () => {
  const names = RESULTS.map(([, overrides]) =>
    nameKind(findKind(createResult(overrides), { ...NOTHING_ELSE, isMissing }))
  )

  expect(new Set(names).size).toBe(RESULTS.length)
})

it("has one kind for results that only differ in what no decision asks about", () => {
  const kinds = ["one", "two"].map((name) =>
    findKind(
      createResult({
        key: `card--${name}/light`,
        storyId: `card--${name}`,
        durationMs: name.length,
        baseline: { image: `old-${name}`, violations: {} },
        outcome: {
          status: "captured",
          visual: { ...changed, image: `new-${name}`, baseline: `old-${name}` },
          accessibility: { ...accessible, violations: [{ ...newIssue, rule: name }] },
          content: null
        },
        decisions: { image: null, violations: "accepted" },
        ignoreReasons: { [name]: "Our brand" }
      }),
      NOTHING_ELSE
    )
  )

  expect(kinds[0]).toEqual(kinds[1])
})

it("keeps the text of a reason out of the kind", () => {
  const kind = findKind(
    createResult({ decisions: { image: null, violations: "accepted" }, ignoreReasons: { label: "Ask Ada first" } }),
    NOTHING_ELSE
  )

  expect(nameKind(kind)).not.toContain("Ada")
})

it("has another kind when two reasons for a result are the same than when they differ", () => {
  const find = (own: string) =>
    findKind(
      createResult({ decisions: { image: null, violations: "accepted" }, ignoreReasons: { label: "Our brand" } }),
      { ...NOTHING_ELSE, own: { ada: { violations: "accepted", ignoreReasons: { label: own } } } }
    )

  expect(find("Our brand")).not.toEqual(find("Later"))
  expect(find("Later")).toEqual(find("Never"))
})
