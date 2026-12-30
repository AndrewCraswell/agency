import type { RunSummary } from "../contracts/reporter.ts"
import type { RunRecord, StoryResult, Violation } from "../contracts/runRecord.ts"

export const contrast: Violation = {
  rule: "color-contrast",
  impact: "serious",
  help: "Text must have enough contrast",
  helpUrl: "https://example.com/color-contrast",
  tags: ["wcag2aa", "wcag143"],
  elements: [
    { target: "h1", html: "<h1>", message: "Contrast is 2 and needs 4.5.", box: [0, 0, 100, 40], contrast: null },
    { target: "p", html: "<p>", message: "Contrast is 3 and needs 4.5.", box: [0, 40, 100, 20], contrast: null }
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
    file: "src/Button.stories.tsx",
    hasTest: false,
    durationMs: 250,
    baseline: { image: "old", violations: {} },
    acceptedViolations: {},
    outcome: {
      status: "captured",
      visual: { status: "unchanged", image: "old", unstable: false },
      accessibility: { status: "checked", reused: false, strict: false, violations: [] },
      content: [0, 0, 1280, 800]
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
    title: "Bigger buttons",
    author: { name: "Ada Kowalski", email: "ada@example.com" },
    startedAt: "2026-01-01T00:00:00.000Z",
    captureMs: 1000,
    workers: 1,
    environment: { id: "windows-a", os: "windows", browser: "chromium", browserVersion: "152" },
    modes: { default: { viewport: { width: 1280, height: 800 } } },
    externalHosts: [],
    unreachableHosts: [],
    results,
    review: null
  }
}

/** The summary of a run with one unchanged story. */
export const passedSummary: RunSummary = {
  passed: true,
  total: 1,
  stories: 1,
  notCaptured: 0,
  unchanged: 1,
  changed: 0,
  new: 0,
  removed: 0,
  failed: 0,
  knownFailures: 0,
  flaky: 0,
  unstable: 0,
  accessibilityFailures: 0,
  storiesToReview: 0,
  toReview: []
}

export function capturedOutcome({ outcome }: StoryResult) {
  if (outcome.status !== "captured") {
    throw new Error("Expected a captured story")
  }

  return outcome
}
