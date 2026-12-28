import type { DeletableObjects } from "@better-apps/refracto/contracts/objectStore"
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { deletedFiles } from "./deletedFiles.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { organizationRecords, type OrganizationRecords } from "./organizationRecords.ts"
import { r2Binding } from "./r2Binding.ts"

let records: OrganizationRecords
let objects: DeletableObjects

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] })
  records = organizationRecords(await memoryDatabase())
  objects = r2Binding(memoryBucket())
  await records.addOrganization({ id: "contoso", workosId: "org_contoso", name: "Contoso" })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function addDeleted(folder: string, fileCount: number): Promise<string> {
  const place = { host: "forge.example", repositoryId: "1", repository: "contoso/shop", folder }
  const id = (await records.addProject({ organizationId: "contoso", name: folder, ...place }))!

  for (let index = 0; index < fileCount; index += 1) {
    await objects.write(`contoso/${id}/images/${index}.png`, new Uint8Array(), { contentType: "image/png" })
  }

  await records.deleteProject(id)

  return id
}

const countFiles = async () => (await objects.list("contoso/", 5000)).length

it("stops in time, and goes on with the next call", async () => {
  await addDeleted("shop", 1500)

  const cleanUp = deletedFiles({
    records,
    objects: {
      ...objects,
      async delete(keys) {
        await objects.delete(keys)
        vi.advanceTimersByTime(20_000)
      }
    }
  })

  await cleanUp()
  expect(await countFiles()).toBe(500)

  await cleanUp()
  expect(await countFiles()).toBe(0)
})

it("goes on with the next project when it has time left", async () => {
  await addDeleted("shop", 3)
  await addDeleted("blog", 3)
  await deletedFiles({ records, objects })()

  expect(await countFiles()).toBe(0)
})

it("tries again a minute after the storage didn't answer", async () => {
  const report = vi.spyOn(console, "error").mockReturnValue()
  await addDeleted("shop", 3)
  await deletedFiles({ records, objects: { ...objects, delete: () => Promise.reject(new Error("down")) } })()

  expect(report).toHaveBeenCalled()

  const cleanUp = deletedFiles({ records, objects })
  await cleanUp()
  expect(await countFiles()).toBe(3)

  vi.advanceTimersByTime(60_000)
  await cleanUp()
  expect(await countFiles()).toBe(0)
})
