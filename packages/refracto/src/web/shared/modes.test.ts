import { describe, expect, it } from "vite-plus/test"
import { sampleChange } from "../testing/samples.ts"
import { describeShot } from "./modes.ts"

const story = sampleChange("dropdown--open")
const [shot] = story.shots

describe("what happened in one mode", () => {
  it.each([
    ["2.11%", {}],
    ["No change", { isChanged: false, toDecide: null, percent: 0 }],
    ["Not captured", { isChanged: false, toDecide: null, isFromEarlierRun: true }],
    ["New issue", { isChanged: false, toDecide: "issues" as const, percent: 0 }],
    ["New baseline", { isChanged: false, toDecide: "picture" as const, percent: 0 }],
    ["New", { before: null, percent: null }],
    ["Removed", { after: null, percent: null, isRemoved: true }],
    ["Failed", { percent: null, hasFailed: true }],
    ["Can’t compare", { before: null, percent: null, isBeforeMissing: true }],
    ["Changed", { percent: 0 }]
  ])("is “%s”", (words, change) => {
    expect(describeShot({ ...shot!, ...change })).toBe(words)
  })
})
