import { isEqual } from "es-toolkit"
import { collect } from "../collect.ts"
import type { BaselineManifest } from "../contracts/baselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { isIncluded } from "../runFilter.ts"
import { joinRun, openSlices, takeSlice } from "../slicedRun.ts"

interface MemoryRecords extends RecordStore {
  /** Starts another store with the same runs and baselines. */
  copy(): MemoryRecords
}

/** Keeps runs and baselines in memory, for a test that needs more stores than it can write to disk in time. */
export function memoryRecords(
  runs: ReadonlyMap<string, RunRecord> = new Map(),
  manifests: ReadonlyMap<string, BaselineManifest> = new Map()
): MemoryRecords {
  const savedRuns = new Map(runs)
  const savedManifests = new Map(manifests)
  let lastChange: Promise<unknown> = Promise.resolve()

  const listRuns = () => [...savedRuns.values()].toSorted((a, b) => b.id.localeCompare(a.id))

  return {
    name: "memory",
    copy: () => memoryRecords(savedRuns, savedManifests),
    saveRun: async (run) => void savedRuns.set(run.id, run),
    async updateRun(id, change) {
      const changed = lastChange.then(async () => {
        const run = savedRuns.get(id)

        if (!run) {
          throw new Error(`There is no run called ${id}.`)
        }

        const next = await joinRun(await change(sliceByResult(run)))
        savedRuns.set(id, next)

        return next
      })

      lastChange = changed.catch(() => null)

      return changed
    },
    loadRun: async (id) => (id === undefined ? listRuns()[0] : savedRuns.get(id)) ?? null,
    listRuns: async (limit, filter = {}) =>
      listRuns()
        .filter((run) => isIncluded(run, filter))
        .slice(0, limit),
    findNewestRun: async (branch) => listRuns().find((run) => run.branch === branch && !run.onlyStories) ?? null,
    loadBaselines: async ({ environment }) => savedManifests.get(environment.id) ?? null,
    findPreviousBaselines: async ({ environment: { id, os, browser } }) =>
      [...savedManifests.values()]
        .filter(({ environment }) => environment.id !== id && environment.os === os && environment.browser === browser)
        .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    async updateBaselines({ environment }, approved) {
      const changes = await collect(approved)
      const current = savedManifests.get(environment.id)
      const entries = new Map(Object.entries(current?.entries ?? {}))

      for (const { key, from, to } of changes) {
        if (!isEqual(entries.get(key) ?? null, from)) {
          throw new Error(`The baseline for ${key} has changed.`)
        }

        if (to) {
          entries.set(key, to)
        } else {
          entries.delete(key)
        }
      }

      savedManifests.set(environment.id, {
        environment,
        createdAt: current?.createdAt ?? new Date().toISOString(),
        entries: Object.fromEntries(entries)
      })

      return null
    }
  }
}

/** The smallest slices that there can be. Whatever only looks at one slice then misses something. */
export const sliceByResult = (run: RunRecord) =>
  openSlices({
    head: takeSlice(run, []),
    async *read() {
      for (const result of run.results) {
        yield takeSlice(run, [result])
      }
    }
  })
