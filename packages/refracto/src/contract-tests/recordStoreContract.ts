import { describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { collect } from "../collect.ts"
import type { BaselineScope } from "../contracts/baselines.ts"
import type { RecordStore, RunFilter } from "../contracts/recordStore.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { saveFlakyMark } from "../engine/decisions.ts"
import { changeSlices, headOf, joinRun, naming } from "../slicedRun.ts"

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
    title: null,
    author: null,
    startedAt: "2026-01-01T00:00:00.000Z",
    captureMs: 1,
    workers: 1,
    environment: scope.environment,
    modes: { default: { viewport: { width: 1280, height: 800 } } },
    externalHosts: [],
    unreachableHosts: [],
    results: [],
    review: null
  }
}

const createResult = (key: string): StoryResult => ({
  key,
  storyId: key.split("/")[0]!,
  title: "Components/Button",
  name: "Small",
  mode: "default",
  file: null,
  hasTest: false,
  durationMs: 0,
  outcome: { status: "removed" },
  baseline: null,
  acceptedViolations: {},
  decisions: { image: null, violations: null }
})

const createSettled = (storyId: string, mode: string): StoryResult => ({
  ...createResult(`${storyId}/${mode}`),
  mode,
  durationMs: mode === "dark" ? 12 : 8,
  baseline: entry,
  outcome: {
    status: "captured",
    visual: { status: "unchanged", image: "one", unstable: false },
    accessibility: { status: "checked", reused: false, strict: false, violations: [] },
    content: null
  }
})

const listRuns = async (store: RecordStore, limit: number, filter?: RunFilter) =>
  Promise.all((await store.openRuns(limit, filter)).map(joinRun))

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

    it("lists the newest runs first, and shows a run's latest state after it is saved again", async () => {
      const store = await createStore()

      expect(await listRuns(store, 5)).toEqual([])

      for (const id of ["2026-01-02", "2026-01-03", "2026-01-01"]) {
        await store.saveRun(createRun(id))
      }

      expect((await listRuns(store, 2)).map(({ id }) => id)).toEqual(["2026-01-03", "2026-01-02"])

      await store.saveRun({ ...createRun("2026-01-02"), title: "Reviewed" })

      expect((await listRuns(store, 5)).map(({ title }) => title)).toEqual([null, "Reviewed", null])
    })

    it("finds the newest run of a branch, whatever its name is", async () => {
      const store = await createStore()

      for (const [id, branch] of [
        ["2026-01-02", "buttons"],
        ["2026-01-03", "buttons/éclair #1%"],
        ["2026-01-01", "buttons"],
        ["2026-01-04", "main"]
      ] as const) {
        await store.saveRun({ ...createRun(id), branch })
      }

      const findNewest = async (branch: string) => (await listRuns(store, 1, { branch }))[0]?.id

      expect(await findNewest("buttons")).toBe("2026-01-02")
      expect(await findNewest("buttons/éclair #1%")).toBe("2026-01-03")
      expect(await findNewest("button")).toBeUndefined()

      await store.saveRun({ ...createRun("2026-01-05"), branch: "buttons", onlyStories: ["button"] })

      expect(await findNewest("buttons")).toBe("2026-01-02")
    })

    it("lists older runs, and those of one branch or pull request", async () => {
      const store = await createStore()
      const pullRequest = { number: 142, url: "https://github.com/ada/shop/pull/142", title: "New buttons" }

      for (const [id, branch, changes] of [
        ["2026-01-01", "buttons", { pullRequest }],
        ["2026-01-02", "main", {}],
        ["2026-01-03", "buttons", { pullRequest }],
        ["2026-01-04", "forms", { pullRequest: { ...pullRequest, number: 14 } }],
        ["2026-01-05", "buttons", { pullRequest, onlyStories: ["button"] }]
      ] as const) {
        await store.saveRun({ ...createRun(id), branch, ...changes })
      }

      const list = async (limit: number, filter: RunFilter) =>
        (await listRuns(store, limit, filter)).map(({ id }) => id)

      expect(await list(2, { before: "2026-01-04" })).toEqual(["2026-01-03", "2026-01-02"])
      expect(await list(5, { before: "2026-01-01" })).toEqual([])
      expect(await list(5, { branch: "buttons" })).toEqual(["2026-01-03", "2026-01-01"])
      expect(await list(5, { branch: "buttons", before: "2026-01-03" })).toEqual(["2026-01-01"])
      expect(await list(5, { branch: "buttons", after: "2026-01-01" })).toEqual(["2026-01-03"])
      expect(await list(5, { after: "2026-01-02", before: "2026-01-04" })).toEqual(["2026-01-03"])
      expect(await list(1, { pullRequest: 142 })).toEqual(["2026-01-03"])
      expect(await list(5, { pullRequest: 1 })).toEqual([])
      expect((await listRuns(store, 1, { pullRequest: 142 }))[0]?.pullRequest).toEqual(pullRequest)
    })

    it("starts each change to a run from what the one before it saved", async () => {
      const store = await createStore()
      await store.saveRun({ ...createRun("2026-01-01"), title: "" })

      const add = (letter: string) =>
        store.updateRun("2026-01-01", async (saved) =>
          changeSlices(saved, (run) => ({ ...run, title: `${run.title}${letter}` }))
        )

      const changed = await Promise.all(["a", "b", "c", "d", "e"].map(add))

      expect(Array.from((await store.loadRun("2026-01-01"))?.title ?? "").toSorted()).toEqual(["a", "b", "c", "d", "e"])
      expect(changed.map((run) => headOf(run).title?.length).toSorted((a, b) => (a ?? 0) - (b ?? 0))).toEqual([
        1, 2, 3, 4, 5
      ])
    })

    it("keeps a run as it was when a change fails, and refuses to change one that doesn't exist", async () => {
      const store = await createStore()
      const run = createRun("2026-01-01")
      await store.saveRun(run)

      await expect(store.updateRun(run.id, () => Promise.reject(new Error("Not now")))).rejects.toThrow("Not now")
      await expect(store.updateRun("2026-01-02", async (missing) => missing)).rejects.toBeInstanceOf(Error)
      expect(await listRuns(store, 5)).toEqual([run])

      const changed = await store.updateRun(run.id, async (saved) =>
        changeSlices(saved, (slice) => ({ ...slice, title: "Later" }))
      )

      expect(await joinRun(changed)).toEqual({ ...run, title: "Later" })
    })

    it("opens the same runs in slices, with all results of a story in one of them", async () => {
      const store = await createStore()
      const keys = ["button--small/dark", "button--small/light", "card--one/light"]
      const results = keys.map(createResult)
      const run = { ...createRun("2026-01-02"), results }
      await store.saveRun({ ...createRun("2026-01-01"), branch: "forms" })
      await store.saveRun(run)

      const [newest, other] = await store.openRuns(2)
      const opened = await store.openRun()

      expect(await Promise.all([newest, opened, await store.openRun(run.id)].map((found) => joinRun(found!)))).toEqual([
        run,
        run,
        run
      ])
      expect(headOf(opened!)).toEqual({ ...run, results: [] })
      expect(headOf(other!).id).toBe("2026-01-01")
      expect((await store.openRuns(5, { branch: "forms" })).map((found) => headOf(found).id)).toEqual(["2026-01-01"])
      expect(await store.openRun("2026-01-03")).toBeNull()

      const slices = await collect(opened!.saved.read())
      const storyIds = slices.flatMap((slice) => [...new Set(slice.results.map(({ storyId }) => storyId))])
      expect(storyIds).toEqual(["button--small", "card--one"])

      const cards = (await collect(opened!.saved.read("card--"))).flatMap((slice) => slice.results)
      expect(cards.filter(({ storyId }) => storyId.startsWith("card--"))).toEqual([results[2]])
    })

    it("changes a story in which nothing had changed, and only reads what someone can decide about", async () => {
      const store = await createStore()
      const names = ["button--small", "button--tall", "card--one", "card--two", "card-group--one"]
      const results = names.flatMap((storyId) => [createSettled(storyId, "dark"), createSettled(storyId, "light")])
      const changed = { ...createResult("card--one/light"), mode: "light" }

      const run = {
        ...createRun("2026-01-01"),
        results: results.map((result) => (result.key === changed.key ? changed : result))
      }

      await store.saveRun(run)

      const listStoryIds = async (slices: AsyncIterable<RunRecord>) => [
        ...new Set((await collect(slices)).flatMap((slice) => slice.results.map(({ storyId }) => storyId)))
      ]

      const saved = (await store.openRun())!.saved

      expect((await listStoryIds(saved.read())).toSorted()).toEqual(names)
      expect(await listStoryIds(saved.readChanges(new Set(["card--two"])))).toEqual(
        expect.arrayContaining(["card--one", "card--two"])
      )
      expect(saved.countSettledIssues()).toBe(0)

      await store.updateRun(run.id, async (latest) =>
        changeSlices(naming(latest, ["card--two"]), (slice) => ({
          ...slice,
          results: slice.results.map((result) =>
            result.storyId === "card--two" ? { ...result, isFlaky: true } : result
          )
        }))
      )

      const later = await store.openRun()

      const flaky = async (slices: AsyncIterable<RunRecord>) =>
        (await collect(slices)).flatMap((slice) => slice.results.flatMap(({ isFlaky, key }) => (isFlaky ? [key] : [])))

      expect(await flaky(later!.saved.read())).toEqual(["card--two/dark", "card--two/light"])
      expect((await joinRun(later!)).results).toHaveLength(10)
    })

    it("marks changed and settled stories of several components as flaky at once", async () => {
      const store = await createStore()
      const run = createRun("2026-01-01")

      const changed = (storyId: string): StoryResult => ({
        ...createSettled(storyId, "default"),
        outcome: {
          status: "captured",
          visual: { status: "new", image: "two", previous: null, unstable: false },
          accessibility: { status: "checked", reused: false, strict: false, violations: [] },
          content: null
        }
      })

      const results = [changed("a--one"), createSettled("a--two", "default"), changed("b--one")]
      const storyIds = results.map(({ storyId }) => storyId)
      await store.saveRun({ ...run, results })
      await store.updateBaselines(
        scope,
        results.map(({ key }) => ({ key, from: null, to: entry }))
      )
      await saveFlakyMark(store, run, { storyIds, isFlaky: true }, scope)

      const entries = (await store.loadBaselines(scope))?.entries ?? {}
      const saved = await store.loadRun(run.id)

      expect(Object.keys(entries).filter((key) => entries[key]?.flaky)).toEqual(results.map(({ key }) => key))
      expect(saved?.results.flatMap(({ key, isFlaky }) => (isFlaky ? [key] : []))).toEqual(
        results.map(({ key }) => key)
      )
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

    it("finds what is approved for some keys, whatever else there is", async () => {
      const store = await createStore()
      const keys = ["button--small/default", "Button--small/default", `${"long-name-".repeat(30)}--one/dark`]
      await store.updateBaselines(
        scope,
        keys.map((key) => ({ key, from: null, to: { ...entry, image: key } }))
      )

      for (const key of keys) {
        expect((await store.loadBaselines(scope, [key]))?.entries[key]?.image).toBe(key)
        expect((await store.findPreviousBaselines(upgraded, [key]))[0]?.entries[key]?.image).toBe(key)
      }

      expect(Object.keys((await store.loadBaselines(scope))?.entries ?? {}).toSorted()).toEqual(keys.toSorted())
    })

    it("keeps how a story fails with its baseline", async () => {
      const store = await createStore()
      const failing = { ...entry, failure: { reason: "play", message: 'No button named "Save"' } } as const
      await store.updateBaselines(scope, [{ key: "button/default", from: null, to: failing }])

      expect((await store.loadBaselines(scope))?.entries).toEqual({ "button/default": failing })
      await expect(store.updateBaselines(scope, [{ key: "button/default", from: entry, to: null }])).rejects.toThrow(
        "button/default"
      )

      await store.updateBaselines(scope, [{ key: "button/default", from: failing, to: entry }])

      expect((await store.loadBaselines(scope))?.entries).toEqual({ "button/default": entry })
    })

    it("keeps what a story ignores, and that it is flaky, with its baseline", async () => {
      const store = await createStore()
      const ignoring = { ...entry, ignored: { areas: [[10, 20, 30, 40]], image: "without" } } as const
      const marked = { ...ignoring, flaky: true } as const
      await store.updateBaselines(scope, [{ key: "button/default", from: null, to: marked }])

      expect((await store.loadBaselines(scope))?.entries).toEqual({ "button/default": marked })

      for (const incomplete of [entry, ignoring, { ...entry, flaky: true } as const]) {
        await expect(
          store.updateBaselines(scope, [{ key: "button/default", from: incomplete, to: null }])
        ).rejects.toThrow("button/default")
      }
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

    it("takes changes that come one by one, and applies none when reading them fails", async () => {
      const store = await createStore()

      async function* list(isBroken: boolean) {
        yield { key: "button/default", from: null, to: entry }
        await Promise.resolve()

        if (isBroken) {
          throw new Error("Not now")
        }

        yield { key: "card/default", from: null, to: entry }
      }

      await expect(store.updateBaselines(scope, list(true))).rejects.toThrow("Not now")
      expect(await store.loadBaselines(scope)).toBeNull()

      await store.updateBaselines(scope, list(false))

      expect(Object.keys((await store.loadBaselines(scope))?.entries ?? {})).toEqual(["button/default", "card/default"])
    })

    it("keeps every baseline when several updates are saved at the same time", async () => {
      const store = await createStore()
      const keys = ["a", "b", "c", "d", "e"].map((name) => `${name}/default`)
      await Promise.all(keys.map((key) => store.updateBaselines(scope, [{ key, from: null, to: entry }])))

      expect(Object.keys((await store.loadBaselines(scope))?.entries ?? {})).toEqual(keys)
    })

    it("keeps environments apart, and lists the others on the same system, newest first", async () => {
      vi.useFakeTimers({ toFake: ["Date"] })
      onTestFinished(() => void vi.useRealTimers())
      const store = await createStore()
      const linux: BaselineScope = { ...scope, environment: { ...scope.environment, id: "linux-a", os: "linux" } }
      const oldest: BaselineScope = { ...scope, environment: { ...scope.environment, id: "oldest" } }

      // Saved out of order, so that neither the ID nor the file order gives the right answer.
      for (const [day, saved] of [
        [2, scope],
        [3, linux],
        [1, oldest]
      ] as const) {
        vi.setSystemTime(new Date(2026, 0, day))
        await store.updateBaselines(saved, [
          { key: "button/default", from: null, to: { ...entry, image: saved.environment.id } }
        ])
      }

      expect(await store.loadBaselines(upgraded)).toBeNull()
      expect((await store.findPreviousBaselines(upgraded)).map(({ environment }) => environment.id)).toEqual([
        scope.environment.id,
        "oldest"
      ])
      expect(await store.findPreviousBaselines(linux)).toEqual([])

      // It stays the oldest, also once everything from its first day is gone.
      vi.setSystemTime(new Date(2026, 0, 4))
      await store.updateBaselines(oldest, [{ key: "card/default", from: null, to: entry }])
      await store.updateBaselines(oldest, [{ key: "button/default", from: { ...entry, image: "oldest" }, to: null }])

      expect((await store.findPreviousBaselines(upgraded)).map(({ environment }) => environment.id)).toEqual([
        scope.environment.id,
        "oldest"
      ])
    })
  })
}
