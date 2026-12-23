import path from "node:path"
import { expect, it, vi } from "vitest"
import { testBlobStore } from "../contract-tests/blobStoreContract.ts"
import { testObjectStore } from "../contract-tests/objectStoreContract.ts"
import { testRecordStore } from "../contract-tests/recordStoreContract.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { localFiles } from "./localFiles.ts"
import { imagesIn, runsIn } from "./objectStorage.ts"

testObjectStore("memoryObjects", async () => memoryObjects())
testBlobStore("imagesIn", async () => imagesIn(memoryObjects()))
testRecordStore("runsIn", async () => ({
  ...localFiles({ baselines: path.join(await createTemporaryFolder(), "baselines") }),
  ...runsIn(memoryObjects(), "shop")
}))

it("writes an image that is already there only once", async () => {
  const objects = memoryObjects()
  const write = vi.spyOn(objects, "write")
  const images = imagesIn(objects)
  await images.write("abc", new Uint8Array([1]))
  await images.write("abc", new Uint8Array([1]))

  expect(write).toHaveBeenCalledOnce()
})

it("keeps the runs of projects apart, and reads a run again only after it changed", async () => {
  const objects = memoryObjects()
  const read = vi.spyOn(objects, "read")
  const shop = runsIn(objects, "@repo/shop")
  await shop.saveRun({ ...createRun([]), id: "2026-01-01" })
  await shop.saveRun({ ...createRun([]), id: "2026-01-02" })
  await runsIn(objects, "@repo/blog").saveRun({ ...createRun([]), id: "2026-01-03" })

  expect((await shop.listRuns(5)).map(({ id }) => id)).toEqual(["2026-01-02", "2026-01-01"])

  await shop.saveRun({ ...createRun([]), id: "2026-01-01", title: "Later" })
  read.mockClear()

  expect((await shop.listRuns(5)).map(({ title }) => title)).toEqual(["Bigger buttons", "Later"])
  expect(read).toHaveBeenCalledOnce()
})
