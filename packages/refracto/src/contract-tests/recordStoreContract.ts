import { describe, expect, it } from "vitest"
import type { BaselineScope } from "../contracts/baselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"

const scope: BaselineScope = {
  project: "shop",
  branch: "main",
  commit: "abc",
  environment: { id: "windows-chromium-151-aaaa", os: "windows", browser: "chromium", browserVersion: "151" }
}
const upgraded: BaselineScope = {
  ...scope,
  environment: { ...scope.environment, id: "windows-chromium-152-bbbb", browserVersion: "152" }
}
const entry = { image: "one", violations: { "color-contrast": 2 } }

function createRun(id: string): RunRecord {
  return {
    formatVersion: 1,
    id,
    project: "shop",
    branch: "main",
    commit: "abc",
    startedAt: "2026-01-01T00:00:00.000Z",
    durationMs: 1,
    workers: 1,
    environment: scope.environment,
    previousEnvironment: null,
    externalHosts: [],
    results: []
  }
}

/** Checks the promises that every record store makes. */
export function testRecordStore(name: string, createStore: () => Promise<RecordStore>): void {
  describe(`${name} as a record store`, () => {
    it("loads the latest run, or a run by ID", async () => {
      const store = await createStore()

      expect(await store.loadRun()).toBeNull()

      await store.saveRun(createRun("2026-01-02"))
      await store.saveRun(createRun("2026-01-01"))

      expect((await store.loadRun())?.id).toBe("2026-01-02")
      expect((await store.loadRun("2026-01-01"))?.id).toBe("2026-01-01")
      expect(await store.loadRun("2020-01-01")).toBeNull()
    })

    it("adds, replaces, and removes baselines", async () => {
      const store = await createStore()
      await store.updateBaselines(scope, [
        { key: "button/default", from: null, to: entry },
        { key: "card/default", from: null, to: entry }
      ])
      await store.updateBaselines(scope, [
        { key: "button/default", from: entry, to: { image: "two", violations: {} } },
        { key: "card/default", from: entry, to: null }
      ])

      expect((await store.loadBaselines(scope))?.entries).toEqual({
        "button/default": { image: "two", violations: {} }
      })
    })

    it("applies no change when one of them is out of date", async () => {
      const store = await createStore()
      await store.updateBaselines(scope, [{ key: "button/default", from: null, to: entry }])

      await expect(
        store.updateBaselines(scope, [
          { key: "card/default", from: null, to: entry },
          { key: "button/default", from: { image: "stale", violations: {} }, to: null }
        ])
      ).rejects.toThrow("button/default")
      expect(Object.keys((await store.loadBaselines(scope))?.entries ?? {})).toEqual(["button/default"])
    })

    it("keeps environments apart, and finds the previous one on the same system", async () => {
      const store = await createStore()
      const linux: BaselineScope = { ...scope, environment: { ...scope.environment, id: "linux-a", os: "linux" } }
      await store.updateBaselines(scope, [{ key: "button/default", from: null, to: entry }])
      await store.updateBaselines(linux, [{ key: "button/default", from: null, to: { ...entry, image: "linux" } }])

      expect(await store.loadBaselines(upgraded)).toBeNull()
      expect((await store.findPreviousBaselines(upgraded))?.entries).toEqual({ "button/default": entry })
      expect(await store.findPreviousBaselines(scope)).toBeNull()
    })
  })
}
