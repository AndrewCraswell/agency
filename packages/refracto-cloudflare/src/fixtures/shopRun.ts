import { createHash } from "node:crypto"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"

export const picture = new Uint8Array(32).fill(1)

/** The name of the picture. */
export const image = createHash("sha256").update(picture).digest("hex")

const newStory: StoryResult = {
  key: "button--primary/default",
  storyId: "button--primary",
  title: "Button",
  name: "Primary",
  mode: "default",
  file: null,
  hasTest: false,
  durationMs: 1,
  baseline: null,
  acceptedViolations: {},
  outcome: {
    status: "captured",
    visual: { status: "new", image, previous: null },
    accessibility: { status: "off" },
    content: null
  },
  decisions: { image: null, violations: null }
}

/** One new story to review, on a pull request. */
export const run: RunRecord = {
  formatVersion: 1,
  id: "2026-01-01",
  project: "shop",
  branch: "feature/buttons",
  commit: "abc",
  title: "Bigger buttons",
  author: null,
  startedAt: "2026-01-01T00:00:00.000Z",
  captureMs: 1,
  workers: 1,
  environment: { id: "linux-a", os: "linux", browser: "chromium", browserVersion: "151" },
  modes: { default: { viewport: { width: 1280, height: 800 } } },
  externalHosts: [],
  unreachableHosts: [],
  results: [newStory],
  review: null
}
