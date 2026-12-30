import path from "node:path"
import { expect, it, vi } from "vite-plus/test"
import { testBlobStore } from "../contract-tests/blobStoreContract.ts"
import { testObjectStore } from "../contract-tests/objectStoreContract.ts"
import { testRecordStore } from "../contract-tests/recordStoreContract.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { headOf } from "../slicedRun.ts"
import { localFiles } from "./localFiles.ts"
import { imagesIn, runsIn } from "./objectStorage.ts"

testObjectStore("memoryObjects", async () => memoryObjects())

testBlobStore("imagesIn", async () => imagesIn(memoryObjects()))

testRecordStore("runsIn", async () => ({
  ...localFiles({ baselines: path.join(await createTemporaryFolder(), "baselines") }),
  ...runsIn(memoryObjects())
}))

it("writes an image that is already there only once", async () => {
  const objects = memoryObjects()
  const write = vi.spyOn(objects, "write")
  const images = imagesIn(objects)
  await images.write("abc", new Uint8Array([1]))
  await images.write("abc", new Uint8Array([1]))

  expect(write).toHaveBeenCalledOnce()
})

it("reads a run again only after it changed", async () => {
  const objects = memoryObjects()
  const read = vi.spyOn(objects, "read")
  const shop = runsIn(objects)
  await shop.saveRun({ ...createRun([]), id: "2026-01-01" })
  await shop.saveRun({ ...createRun([]), id: "2026-01-02" })

  expect((await shop.listRuns(5)).map(({ id }) => id)).toEqual(["2026-01-02", "2026-01-01"])

  await shop.saveRun({ ...createRun([]), id: "2026-01-01", title: "Later" })
  read.mockClear()

  expect((await shop.listRuns(5)).map(({ title }) => title)).toEqual(["Bigger buttons", "Later"])
  expect(read).toHaveBeenCalledOnce()
})

it("reads only one run to find the newest one of a branch", async () => {
  const objects = memoryObjects()
  const shop = runsIn(objects)

  for (const [id, branch] of [
    ["2026-01-01", "buttons"],
    ["2026-01-02", "buttons"],
    ["2026-01-03", "main"]
  ] as const) {
    await shop.saveRun({ ...createRun([]), id, branch })
  }

  const read = vi.spyOn(objects, "read")

  expect((await runsIn(objects).findNewestRun("buttons"))?.id).toBe("2026-01-02")
  expect(read).toHaveBeenCalledOnce()
})

it("tells whether a run changed without reading it", async () => {
  const objects = memoryObjects()
  const runs = runsIn(objects)
  await runs.saveRun(createRun([]))
  const read = vi.spyOn(objects, "read")
  const before = await runs.listVersions(5)
  await runs.saveRun({ ...createRun([]), title: "Another title" })
  const after = await runs.listVersions(5)

  expect(before).toHaveLength(1)
  expect(after.map(({ key }) => key)).toEqual(before.map(({ key }) => key))
  expect(after[0]!.version).not.toBe(before[0]!.version)
  expect(read).not.toHaveBeenCalled()
})

it("lists the files of runs with their versions, also those of one branch", async () => {
  const runs = runsIn(memoryObjects())

  for (const [id, branch] of [
    ["2026-01-01", "buttons"],
    ["2026-01-02", "forms"],
    ["2026-01-03", "buttons"]
  ] as const) {
    await runs.saveRun({ ...createRun([]), id, branch })
  }

  const all = await runs.listFiles(5)
  const read = await runs.readFile("2026-01-03")

  expect(all.map(({ id }) => id)).toEqual(["2026-01-03", "2026-01-02", "2026-01-01"])
  expect(read?.version).toBe(all[0]!.version)
  expect(headOf(read!.run)).toEqual(await runs.loadRun("2026-01-03"))
  expect(await runs.listFiles(5, { branch: "buttons" })).toEqual([all[0], all[2]])
  expect(await runs.listFiles(1, { before: "2026-01-03" })).toEqual([all[1]])
  expect(await runs.readFile("2026-01-04")).toBeNull()
})

it("tells that the first run has started, until there are results", async () => {
  const runs = runsIn(memoryObjects())
  const run = createRun([])

  expect(await runs.listVersions(5)).toEqual([])

  await runs.started.save({ ...run, isUploadingStorybook: false, hasStopped: false })
  const started = await runs.listVersions(5)
  await runs.saveRun(run)

  expect(started).toHaveLength(1)
  expect(await runs.listVersions(5)).toHaveLength(1)
  expect(await runs.listVersions(5)).not.toEqual(started)
})

it("keeps runs that have started apart from the finished ones", async () => {
  const objects = memoryObjects()
  const shop = runsIn(objects)

  const start = (id: string) => ({
    id,
    project: "shop",
    branch: "buttons",
    commit: "abc",
    title: "Bigger buttons",
    author: null,
    startedAt: "2026-01-01T00:00:00Z",
    isUploadingStorybook: true,
    hasStopped: false
  })

  await shop.started.save(start("2026-01-01"))
  await shop.started.save(start("2026-01-02"))
  await shop.started.save({ ...start("2026-01-01"), hasStopped: true })

  expect((await shop.started.list(5)).map(({ id }) => id)).toEqual(["2026-01-02", "2026-01-01"])
  expect(await shop.started.list(1)).toHaveLength(1)
  expect((await shop.started.list(5, "2026-01-01")).map(({ id }) => id)).toEqual(["2026-01-02"])
  expect(await shop.started.load("2026-01-01")).toEqual({ ...start("2026-01-01"), hasStopped: true })
  expect(await shop.listRuns(5)).toEqual([])
})
