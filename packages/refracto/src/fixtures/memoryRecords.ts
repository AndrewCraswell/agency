import { isEqual, partition, uniqBy } from "es-toolkit"
import { collect } from "../collect.ts"
import type { BaselineManifest } from "../contracts/baselines.ts"
import type { RecordStore, RunFilter } from "../contracts/recordStore.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { linesInMemory } from "../linesInMemory.ts"
import { nameKind } from "../resultKind.ts"
import { isIncluded } from "../runFilter.ts"
import { listKinds, toPage, toStandIns } from "../runPage.ts"
import { gatherSettled, isSettled } from "../settledStories.ts"
import { joinRun, joinSlices, openSlices, perSlice, takeSlice } from "../slicedRun.ts"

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

  const findRun = (id?: string) => (id === undefined ? listRuns()[0] : savedRuns.get(id)) ?? null

  const findRuns = (limit: number, filter: RunFilter = {}) =>
    listRuns()
      .filter((run) => isIncluded(run, filter))
      .slice(0, limit)

  return {
    name: "memory",
    copy: () => memoryRecords(savedRuns, savedManifests),
    async saveRun(run, slices) {
      savedRuns.set(run.id, slices ? joinSlices(run, await collect(slices)) : run)
    },
    async updateRun(id, change) {
      const changed = lastChange.then(async () => {
        const run = savedRuns.get(id)

        if (!run) {
          throw new Error(`There is no run called ${id}.`)
        }

        const updated = await joinRun(await change(sliceByStory(run)))
        savedRuns.set(id, updated)

        return sliceByStory(updated)
      })

      lastChange = changed.catch(() => null)

      return changed
    },
    async openRun(id) {
      const run = findRun(id)

      return run && sliceByStory(run)
    },
    openRuns: async (limit, filter) => findRuns(limit, filter).map(sliceByStory),
    loadRun: async (id) => findRun(id),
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

/**
 * The smallest slices that there can be. Whatever only looks at one slice then misses something, and so does whatever needs
 * more of the settled stories than their summary, or more of the others than their kinds.
 */
export function sliceByStory(run: RunRecord): SlicedRun {
  const stories: (readonly StoryResult[])[] = [...Map.groupBy(run.results, ({ storyId }) => storyId).values()]
  const [settled, changed] = partition(stories, isSettled)
  const summary = gatherSettled()
  settled.forEach(summary.add)
  const { examples, issueCount } = summary.finish()
  const head = takeSlice(run, [])
  const owner = { head, review: 0 }
  const kindsOf = perSlice((story: readonly StoryResult[]) => listKinds(toPage(takeSlice(run, story), owner.review)))
  const isIn = (storyIds: ReadonlySet<string>, story: readonly StoryResult[]) => storyIds.has(story[0]!.storyId)

  async function* readWhere(isWanted: (story: readonly StoryResult[]) => boolean) {
    for (const story of stories.filter(isWanted)) {
      yield takeSlice(run, story)
    }
  }

  const read = () => readWhere(() => true)

  async function* readExamples() {
    yield takeSlice(run, examples)
  }

  return openSlices({
    head,
    lines: linesInMemory(head, read),
    read,
    readExamples,
    async *readChanges() {
      yield* readWhere((story) => changed.includes(story))
      yield* readExamples()
    },
    readStories: (storyIds) => readWhere((story) => isIn(storyIds, story)),
    readKinds: async (storyIds) =>
      toStandIns(owner, uniqBy(stories.filter((story) => !isIn(storyIds, story)).flatMap(kindsOf), nameKind)),
    readAlike: (standIns, storyIds) =>
      readWhere((story) => isIn(storyIds, story) || kindsOf(story).some((kind) => standIns.has(nameKind(kind)))),
    countSettledIssues: () => issueCount
  })
}
