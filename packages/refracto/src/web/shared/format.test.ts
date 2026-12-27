import { describe, expect, it } from "vite-plus/test"
import { afterVerb, formatAge, formatDay, formatDuration, formatMode, formatPercent, formatSeconds } from "./format.ts"

describe("how much changed", () => {
  it("never rounds a real change down to nothing", () => {
    expect(formatPercent(0)).toBe("0.00%")
    expect(formatPercent(0.0004)).toBe("<0.01%")
    expect(formatPercent(6.428)).toBe("6.43%")
  })
})

it("says how long a step took more exactly than a whole test", () => {
  expect([12.4, 5020].map(formatDuration)).toEqual(["12 ms", "5.02 s"])
  expect([351, 5276].map(formatSeconds)).toEqual(["0.4 s", "5.3 s"])
})

it("names a mode with its screen size, or without one when the mode is gone", () => {
  expect(formatMode("Phone, dark", { width: 390, height: 844 })).toBe("Phone, dark, 390\u00a0×\u00a0844")
  expect(formatMode("Light Tablet", null)).toBe("Light Tablet")
})

describe("which day", () => {
  const now = new Date("2026-03-12T10:30:00")

  it.each([
    ["2026-03-12T00:10:00", "Today"],
    ["2026-03-11T23:50:00", "Yesterday"],
    ["2026-03-09T12:00:00", "9 Mar"]
  ])("calls %s %s", (time, expected) => {
    expect(formatDay(new Date(time).toISOString(), now)).toBe(expected)
  })
})

describe("how long ago", () => {
  const now = new Date("2026-03-12T10:30:00")

  it.each([
    ["2026-03-12T10:29:30", "Just now"],
    ["2026-03-12T10:16:00", "14 min ago"],
    ["2026-03-12T08:20:00", "2 hr ago"],
    ["2026-03-11T23:50:00", "Yesterday"],
    ["2026-03-09T12:00:00", "9 Mar"]
  ])("shows %s as %s", (time, expected) => {
    expect(formatAge(new Date(time).toISOString(), now)).toBe(expected)
  })
})

it.each([
  ["Just now", "just now"],
  ["8 min ago", "8 min ago"],
  ["Yesterday", "yesterday"],
  ["9 Mar", "on 9 Mar"]
])("puts “%s” after a verb as “%s”", (age, expected) => {
  expect(afterVerb(age)).toBe(expected)
})
