import { describe, expect, it } from "vitest"
import { sampleChange } from "../testing/samples.ts"
import { describeModes, describeShot } from "./modes.ts"

const story = sampleChange("dropdown--open")
const [shot] = story.shots

/** The story with a change in only some of its modes. */
function changedIn(...labels: readonly string[]) {
  return { ...story, shots: story.shots.map((other) => ({ ...other, isChanged: labels.includes(other.label) })) }
}

describe("what happened in one mode", () => {
  it.each([
    ["2.11%", {}],
    ["No change", { isChanged: false, percent: 0 }],
    ["Not captured", { isChanged: false, isFromEarlierRun: true }],
    ["New", { before: null, percent: null }],
    ["Removed", { after: null, percent: null, isRemoved: true }],
    ["Failed", { percent: null, hasFailed: true }],
    ["Can’t compare", { before: null, percent: null, isBeforeMissing: true }],
    ["Changed", { percent: 0 }]
  ])("is “%s”", (words, change) => {
    expect(describeShot({ ...shot!, ...change })).toBe(words)
  })
})

describe("which modes a change is in", () => {
  it.each([
    [["Dark, 1280 × 800", "Dark, 390 × 844"], "Dark only"],
    [["Light, 390 × 844", "Dark, 390 × 844"], "390 × 844 only"],
    [["Dark, 390 × 844"], "1 of 4 modes"],
    [story.shots.map(({ label }) => label), null]
  ])("says so for %j", (labels, words) => {
    expect(describeModes(changedIn(...labels))).toBe(words)
  })

  it("says when the whole story is new or gone", () => {
    expect(describeModes(sampleChange("card--elevated"))).toBe("New")
    expect(describeModes({ ...story, status: "removed" })).toBe("Removed")
  })

  it("leaves out examples, which are different stories", () => {
    expect(describeModes({ status: "new", shots: [{ ...shot!, example: "Card" }] })).toBeNull()
  })
})
