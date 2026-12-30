import { expect, it, vi } from "vite-plus/test"
import type { RunRecord } from "../contracts/runRecord.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { runsIn } from "./objectStorage.ts"
import { createRunMemory } from "./runMemory.ts"

const STORIES = ["button", "card", "dialog"]

/** A run where everything takes another time than in the runs before, as in a real one. */
function createDay(day: number, overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    ...createRun(STORIES.map((key) => createResult({ key, storyId: key, durationMs: day }))),
    id: `2026-01-0${day}`,
    pictureSizes: { old: [1280, 800] },
    ...overrides
  }
}

/** Saves runs that have nothing in common, with about 100,000 characters each. */
const createLargeDay = (day: number) => createDay(day, { title: String(day).repeat(100_000) })

async function openProject(runs: readonly RunRecord[], memory = createRunMemory()) {
  const objects = memoryObjects()
  await Promise.all(runs.map((run) => runsIn(objects).saveRun(run)))
  const read = vi.spyOn(objects, "read")
  const project = runsIn(objects, memory)

  return {
    ...project,
    read,
    listIds: async (limit = 30) => (await project.listRuns(limit)).map(({ id }) => id)
  }
}

it("has equal results of several runs only once, and changes none", async () => {
  const changed = createResult({ key: "card", storyId: "card", outcome: { status: "removed" } })
  const days = [createDay(3), createDay(2, { results: [changed] }), createDay(1)]
  const project = await openProject(days)
  const runs = await project.listRuns(30)

  expect(runs).toEqual(days)
  expect(runs[2]!.results[0]!.outcome).toBe(runs[0]!.results[0]!.outcome)
  expect(runs[2]!.pictureSizes).toBe(runs[0]!.pictureSizes)
  expect(runs[1]!.results[0]!.outcome).toEqual({ status: "removed" })
})

it("keeps a value that only one of two runs has", async () => {
  const flaky = createResult({ isFlaky: true })
  const [first, second] = [createDay(2, { results: [flaky] }), createDay(1, { results: [createResult()] })]
  const project = await openProject([first, second])

  expect(await project.listRuns(30)).toEqual([first, second])
})

it("leaves out the oldest runs when there is no room for all, and doesn't read them again", async () => {
  const { listIds, read } = await openProject([1, 2, 3].map(createLargeDay), createRunMemory(250_000))

  expect(await listIds()).toEqual(["2026-01-03", "2026-01-02"])

  read.mockClear()

  expect(await listIds()).toEqual(["2026-01-03", "2026-01-02"])
  expect(read).not.toHaveBeenCalled()
})

it("shows the newest run even when it needs more than there is", async () => {
  const { listIds } = await openProject([1, 2].map(createLargeDay), createRunMemory(50_000))

  expect(await listIds()).toEqual(["2026-01-02"])
})

it("forgets the project that nobody has looked at for the longest time", async () => {
  const memory = createRunMemory(250_000)
  const shop = await openProject([createLargeDay(1)], memory)
  const blog = await openProject([createLargeDay(2)], memory)
  const bank = await openProject([createLargeDay(3)], memory)
  await shop.listIds()
  await blog.listIds()
  await shop.listIds()
  await bank.listIds()
  const all = [shop, blog, bank]
  all.forEach(({ read }) => read.mockClear())
  await shop.listIds()
  await bank.listIds()

  expect(all.map(({ read }) => read.mock.calls.length)).toEqual([0, 0, 0])
  expect(await blog.listIds()).toEqual(["2026-01-02"])
  expect(blog.read).toHaveBeenCalledOnce()
})

it("forgets runs that are no longer among the newest", async () => {
  const { listIds, read, saveRun } = await openProject([createDay(1), createDay(2)])
  await listIds(2)
  await saveRun(createDay(3))

  expect(await listIds(2)).toEqual(["2026-01-03", "2026-01-02"])

  read.mockClear()

  expect(await listIds(3)).toEqual(["2026-01-03", "2026-01-02", "2026-01-01"])
  expect(read).toHaveBeenCalledOnce()
})

it("remembers the other runs when someone asks only for the newest", async () => {
  const { listIds, loadRun, read } = await openProject([createDay(1), createDay(2)])
  await listIds()
  read.mockClear()

  expect((await loadRun())?.id).toBe("2026-01-02")
  expect(await listIds()).toEqual(["2026-01-02", "2026-01-01"])
  expect(read).not.toHaveBeenCalled()
})

it("doesn't read a run again that someone has just opened", async () => {
  const { listIds, loadRun, read } = await openProject([createDay(1), createDay(2)])
  const opened = await loadRun("2026-01-01")

  expect(opened).toEqual(createDay(1))
  expect(await listIds()).toEqual(["2026-01-02", "2026-01-01"])
  expect(read).toHaveBeenCalledTimes(2)
})

it("remembers only as many opened runs as there is room for", async () => {
  const { listIds, loadRun, read } = await openProject([1, 2, 3, 4].map(createLargeDay), createRunMemory(250_000))

  for (const day of [4, 3, 2, 1]) {
    expect((await loadRun(`2026-01-0${day}`))?.id).toBe(`2026-01-0${day}`)
  }

  read.mockClear()

  expect(await listIds()).toEqual(["2026-01-04", "2026-01-03"])
  expect(read).toHaveBeenCalledTimes(2)
})

it.each([
  ["changed", createDay(1, { title: "Another title" })],
  ["replaced", createDay(2)]
])("still counts what a run shared with one that was %s", async (_, next) => {
  const message = "x".repeat(100_000)
  const outcome = { status: "failed" as const, reason: "render" as const, message, image: null, content: null }
  const results = [createResult({ outcome })]
  const memory = createRunMemory(150_000)
  const shop = await openProject([createDay(1, { results })], memory)
  const blog = await openProject([createLargeDay(1)], memory)
  await shop.listIds(1)
  await shop.saveRun({ ...next, results })
  await shop.listIds(1)
  await blog.listIds()
  shop.read.mockClear()
  await shop.listIds(1)

  expect(shop.read).toHaveBeenCalledOnce()
})

it("shows all runs when another project needs the room in the meantime", async () => {
  const memory = createRunMemory(250_000)
  const shop = await openProject([1, 2].map(createLargeDay), memory)
  const blog = await openProject([3, 4].map(createLargeDay), memory)
  await shop.listIds()
  await shop.saveRun(createDay(3))
  const { read } = shop
  const gate = Promise.withResolvers<null>()
  read.mockImplementationOnce(async () => gate.promise)
  const listing = shop.listIds()
  await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(3))
  await blog.listIds()
  gate.resolve(null)

  expect(await listing).toEqual(["2026-01-02", "2026-01-01"])
})
