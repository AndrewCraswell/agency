import { expect, it } from "vitest"
import type { BaselineEntry, BaselineManifest } from "../contracts/baselines.ts"
import { createBaselineFinder } from "./storyBaseline.ts"

const key = "button--primary/default"

const find = (...manifests: Parameters<typeof createBaselineFinder>) => createBaselineFinder(...manifests)(key)

function manifest(browserVersion: string, entry?: BaselineEntry): BaselineManifest {
  return {
    environment: { id: `windows-${browserVersion}`, os: "windows", browser: "chromium", browserVersion },
    createdAt: "2026-01-01T00:00:00.000Z",
    entries: entry ? { [key]: entry } : {}
  }
}

it("looks past an environment whose review was never finished", () => {
  const found = find(manifest("152"), [
    manifest("151"),
    manifest("150", { image: "approved", violations: { "color-contrast": 2 } }),
    manifest("149", { image: "outdated", violations: {} })
  ])

  expect(found).toMatchObject({
    baseline: null,
    previous: { environment: { browserVersion: "150" }, image: "approved" },
    acceptedViolations: { "color-contrast": 2 }
  })
})

it("still finds the earlier image when only the violations were accepted here", () => {
  const found = find(manifest("152", { image: null, violations: { label: 1 } }), [
    manifest("151", { image: "approved", violations: { "color-contrast": 2 } })
  ])

  expect(found).toMatchObject({ previous: { image: "approved" }, acceptedViolations: { label: 1 } })
})

it("finds what the earlier image ignores together with it", () => {
  const ignored = { areas: [[0, 0, 10, 10]], image: "without" } as const
  const found = find(manifest("152"), [manifest("151", { image: "approved", ignored, violations: {} })])

  expect(found.previous).toMatchObject({ image: "approved", ignored })
})

it("ignores other environments once the image is approved here", () => {
  const found = find(manifest("152", { image: "current", violations: {} }), [
    manifest("151", { image: "approved", violations: { "color-contrast": 2 } })
  ])

  expect(found).toMatchObject({ baseline: { image: "current" }, previous: null, acceptedViolations: {} })
})

it("keeps a failure that was recorded before a browser upgrade, until the story has a baseline here", () => {
  const failure = { reason: "play", message: "Invariant failed" } as const
  const earlier = [manifest("151", { image: null, violations: {}, failure })]

  expect(find(manifest("152"), earlier).knownFailure).toEqual(failure)
  expect(find(manifest("152", { image: "current", violations: {} }), earlier).knownFailure).toBeNull()
})

it("keeps the flaky mark after a browser upgrade, until someone takes it away here", () => {
  const earlier = [manifest("151", { image: "approved", violations: {}, flaky: true })]

  expect(find(manifest("152"), earlier).isFlaky).toBe(true)
  expect(find(manifest("152", { image: null, violations: {} }), earlier).isFlaky).toBe(false)
})

it("gives the flaky mark to a mode that was added since, but not to one that has its own baseline", () => {
  const withDark = (flaky: boolean, own?: BaselineEntry): BaselineManifest => ({
    ...manifest("152", own),
    entries: {
      "button--primary/dark": { image: "dark", violations: {}, ...(flaky && { flaky }) },
      "button--secondary/dark": { image: "other", violations: {}, flaky: true },
      ...(own && { [key]: own })
    }
  })

  expect(find(withDark(true), [])).toMatchObject({ baseline: null, isFlaky: true })
  expect(find(withDark(false), [withDark(true)]).isFlaky).toBe(false)
  expect(find(withDark(true, { image: "own", violations: {} }), []).isFlaky).toBe(false)
})

it("finds nothing for a story that no environment has", () => {
  expect(find(null, [manifest("151")])).toEqual({
    baseline: null,
    previous: null,
    acceptedViolations: {},
    knownFailure: null,
    isFlaky: false
  })
})
