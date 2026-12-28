import { describe, expect, it } from "vite-plus/test"
import { DEFAULT_CHECKS } from "../checks.ts"
import type { StoryResult, VisualResult } from "../contracts/runRecord.ts"
import { contrast, createResult } from "../fixtures/results.ts"
import { applyChecks, listUnstable, RECENT_RUNS } from "./applyChecks.ts"
import { listReasons, passes } from "./gate.ts"

const KEY = createResult().key

function changeOf(differentPixels: number, more: { unstable?: boolean; unstableInRun?: string } = {}): VisualResult {
  return {
    status: "changed",
    image: "new",
    baseline: "old",
    comparison: {
      status: "different",
      differentPixels,
      totalPixels: 10_000,
      sizeChanged: false,
      areas: [],
      diffImage: ""
    },
    unstable: false,
    ...more
  }
}

function resultWith(visual: VisualResult, isStrict = false): StoryResult {
  return createResult({
    outcome: {
      status: "captured",
      visual,
      accessibility: { status: "checked", reused: false, strict: isStrict, violations: [{ ...contrast, isNew: true }] },
      content: null
    },
    decisions: { image: null, violations: null }
  })
}

const calm = resultWith({ status: "unchanged", image: "old", unstable: false })

const runsWith = (count: number, keys: readonly string[]) =>
  Array.from({ length: count }, (_, index) => ({ id: String(index), keys }))

it("changes nothing in a project without settings", () => {
  const results = [resultWith(changeOf(1, { unstable: true })), calm]

  expect(applyChecks(results, DEFAULT_CHECKS, runsWith(49, [KEY]))).toEqual(results)
})

describe("ignoring small changes", () => {
  const checks = { ...DEFAULT_CHECKS, ignoreBelowPercent: 0.1 }

  it("keeps the approved picture of a story that changed less than the limit", () => {
    const [result] = applyChecks([resultWith(changeOf(9))], checks)

    expect(result?.outcome).toMatchObject({ visual: { status: "unchanged", image: "old", unstable: false } })
  })

  it("asks about a change that reaches the limit", () => {
    const result = resultWith(changeOf(10))

    expect(applyChecks([result], checks)).toEqual([result])
  })

  it("asks when there is no picture to compare with", () => {
    const result = resultWith({
      status: "changed",
      image: "new",
      baseline: "old",
      comparison: { status: "unavailable" },
      unstable: false
    })

    expect(applyChecks([result], checks)).toEqual([result])
  })
})

describe("calling a story flaky", () => {
  const checks = { ...DEFAULT_CHECKS, flakyAfterRuns: 3 }

  const isFlaky = (result: StoryResult, earlier = runsWith(2, [KEY])) =>
    applyChecks([result], checks, earlier)[0]?.isFlaky

  it("counts this run with the ones before it", () => {
    expect(isFlaky(resultWith(changeOf(500, { unstable: true })))).toBe(true)
    expect(isFlaky(calm)).toBeUndefined()
    expect(isFlaky(calm, runsWith(3, [KEY]))).toBe(true)
    expect(isFlaky(calm, runsWith(3, ["another"]))).toBeUndefined()
  })

  it("doesn’t count what an earlier run found a second time", () => {
    const result = resultWith(changeOf(500, { unstable: true, unstableInRun: "1" }))

    expect(isFlaky(result)).toBeUndefined()
    expect(listUnstable([result, resultWith(changeOf(500, { unstable: true }))])).toEqual([KEY])
  })

  it("doesn’t count it again either when the change is small enough to pass", () => {
    const result = resultWith(changeOf(5, { unstable: true, unstableInRun: "1" }))
    const results = applyChecks([result], { ...checks, ignoreBelowPercent: 0.1 }, runsWith(2, [KEY]))

    expect(results).toMatchObject([{ outcome: { visual: { status: "unchanged", unstable: false } } }])
    expect(results[0]?.isFlaky).toBeUndefined()
    expect(listUnstable(results)).toEqual([])
  })

  it("forgets runs that are too long ago", () => {
    expect(isFlaky(calm, [...runsWith(RECENT_RUNS - 1, []), ...runsWith(3, [KEY])])).toBeUndefined()
  })

  it("asks about the first picture of a story", () => {
    const fresh = { ...resultWith({ status: "new", image: "new", previous: null, unstable: true }), baseline: null }

    expect(isFlaky(fresh)).toBeUndefined()
  })
})

describe("new accessibility issues", () => {
  const checks = { ...DEFAULT_CHECKS, blocksNewIssues: false }

  it("lets them pass, and still lists them", () => {
    const [result] = applyChecks([calm], checks)

    expect(passes(calm)).toBe(false)
    expect(result && passes(result)).toBe(true)
    expect(result?.outcome).toMatchObject({ accessibility: { violations: [{ rule: "color-contrast", isNew: false }] } })
  })

  it("still blocks a story that allows none", () => {
    const [result] = applyChecks([resultWith({ status: "unchanged", image: "old", unstable: false }, true)], checks)

    expect(result && listReasons(result)).toEqual(["accessibility"])
  })
})
