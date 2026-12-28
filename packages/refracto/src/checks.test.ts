import { expect, it } from "vite-plus/test"
import { DEFAULT_CHECKS, formatChecks, parseChecks, type Checks } from "./checks.ts"

const checks: Checks = { ignoreBelowPercent: 0.1, flakyAfterRuns: 3, blocksNewIssues: false }

it("reads what it writes", () => {
  expect(parseChecks(formatChecks(checks), "settings.json")).toEqual(checks)
  expect(formatChecks(DEFAULT_CHECKS)).toBe(
    '{\n  "ignoreBelowPercent": 0,\n  "flakyAfterRuns": null,\n  "blocksNewIssues": true\n}\n'
  )
})

it("lets a file leave out what stays the same", () => {
  expect(parseChecks('{ "ignoreBelowPercent": 0.5 }', "settings.json")).toEqual({
    ...DEFAULT_CHECKS,
    ignoreBelowPercent: 0.5
  })
  expect(parseChecks(null, "settings.json")).toEqual(DEFAULT_CHECKS)
})

it.each(["{", '{ "flakyAfterRuns": "3" }', '{ "ignoreBelowPercent": -1 }'])(
  "says which file is broken: %s",
  (content) => {
    expect(() => parseChecks(content, "apps/shop/.refracto/settings.json")).toThrow("apps/shop/.refracto/settings.json")
  }
)
