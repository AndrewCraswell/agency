import { readFile } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vitest"
import type { Reporter } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"

const run: RunRecord = {
  formatVersion: 1,
  id: "run-1",
  project: "shop",
  branch: "main",
  commit: "abc",
  startedAt: "2026-01-01T00:00:00.000Z",
  durationMs: 1200,
  workers: 2,
  environment: { id: "env", os: "windows", browser: "chromium", browserVersion: "151" },
  previousEnvironment: null,
  externalHosts: [],
  results: [
    {
      key: "button--primary/default",
      storyId: "button--primary",
      title: "Button",
      name: "Primary",
      mode: "default",
      durationMs: 300,
      baseline: null,
      outcome: { status: "failed", reason: "play", message: 'Expected "Save" & got <nothing>' },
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
        unchanged: 0,
        changed: 0,
        new: 0,
        removed: 0,
        failed: 1,
        unstable: 0,
        accessibilityFailures: 0
      }
      const file = await reporter.write(run, summary, directory)

      expect(path.dirname(path.resolve(file))).toBe(path.resolve(directory))
      expect(await readFile(file, "utf8")).toContain("Primary")
    })
  })
}
