import { describe, expect, it } from "vite-plus/test"
import { formatCountdown } from "./formatCountdown.ts"

describe("formatCountdown", () => {
  it.each([
    [60, "1:00"],
    [42, "0:42"],
    [5, "0:05"]
  ])("shows %i seconds as %s", (seconds, text) => {
    expect(formatCountdown(seconds)).toBe(text)
  })
})
