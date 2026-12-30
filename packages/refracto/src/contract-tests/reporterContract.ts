import { readFile } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vite-plus/test"
import type { Reporter } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { sliceRun } from "../slicedRun.ts"

const run: RunRecord = {
  formatVersion: 1,
  id: "run-1",
  project: "shop",
  branch: "main",
  commit: "abc",
  title: null,
  author: null,
  startedAt: "2026-01-01T00:00:00.000Z",
  captureMs: 1200,
  workers: 2,
  environment: { id: "env", os: "windows", browser: "chromium", browserVersion: "151" },
  modes: { default: { viewport: { width: 1280, height: 800 } } },
  externalHosts: [],
  unreachableHosts: [],
  review: null,
  results: [
    {
      key: "button--primary/default",
      storyId: "button--primary",
      title: "Button",
      name: "Primary",
      mode: "default",
      file: null,
      hasTest: true,
      durationMs: 300,
      baseline: null,
      acceptedViolations: {},
      outcome: {
        status: "failed",
        reason: "play",
        message: 'Expected "Save" & got <nothing>',
        image: null,
        content: null
      },
      decisions: { image: null, violations: null }
    }
  ]
}

/** Checks the promises that every reporter makes. */
export function testReporter(name: string, reporter: Reporter, createDirectory: () => Promise<string>): void {
  describe(`${name} as a reporter`, () => {
    it("writes one file inside the output folder that names each story", async () => {
      const directory = path.join(await createDirectory(), "not-created-yet")

      const summary = {
        passed: false,
        total: 1,
        stories: 1,
        notCaptured: 0,
        unchanged: 0,
        changed: 0,
        new: 0,
        removed: 0,
        failed: 1,
        knownFailures: 0,
        flaky: 0,
        unstable: 0,
        accessibilityFailures: 0,
        storiesToReview: 0,
        toReview: []
      }

      const file = await reporter.write(sliceRun(run), summary, directory)

      expect(path.dirname(path.resolve(file))).toBe(path.resolve(directory))
      expect(await readFile(file, "utf8")).toContain("Primary")
    })
  })
}
