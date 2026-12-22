import type { RunSummary } from "../contracts/reporter.ts"
import type { RunRecord, StoryResult, Violation } from "../contracts/runRecord.ts"

export const contrast: Violation = {
  rule: "color-contrast",
  impact: "serious",
  help: "Text must have enough contrast",
  helpUrl: "https://example.com/color-contrast",
  elements: [
    { target: "h1", html: "<h1>" },
    { target: "p", html: "<p>" }
  ]
}

/** A story that matches its baseline and has no violations, with any parts replaced. */
export function createResult(overrides: Partial<StoryResult> = {}): StoryResult {
  return {
    key: "button--primary/default",
    storyId: "button--primary",
    title: "Button",
    name: "Primary",
    mode: "default",
    durationMs: 250,
    baseline: { image: "old", violations: {} },
    outcome: {
      status: "captured",
      visual: { status: "unchanged", image: "old", unstable: false },
      accessibility: { status: "checked", reused: false, strict: false, accepted: {}, violations: [] }
    },
    decisions: { image: null, violations: null },
    ...overrides
  }
}

export function createRun(results: readonly StoryResult[]): RunRecord {
  return {
    formatVersion: 1,
    id: "run-1",
    project: "shop",
    branch: "main",
    commit: "abc",
    startedAt: "2026-01-01T00:00:00.000Z",
    durationMs: 1000,
    workers: 1,
    environment: { id: "windows-a", os: "windows", browser: "chromium", browserVersion: "152" },
    previousEnvironment: null,
    externalHosts: [],
    results
  }
}

/** The summary of a run with one unchanged story. */
export const passedSummary: RunSummary = {
  passed: true,
  total: 1,
  unchanged: 1,
  changed: 0,
  new: 0,
  removed: 0,
  failed: 0,
  unstable: 0,
  accessibilityFailures: 0
}
