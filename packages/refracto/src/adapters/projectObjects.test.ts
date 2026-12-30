import { expect, it } from "vite-plus/test"
import { testObjectStore } from "../contract-tests/objectStoreContract.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createRun } from "../fixtures/results.ts"
import { imagesIn, runsIn } from "./objectStorage.ts"
import { deleteProjectObjects, projectObjects } from "./projectObjects.ts"

const contentType = "text/plain"
const bytes = new Uint8Array([1])
const contoso = { organization: "contoso", project: "shop" }

testObjectStore("projectObjects", async () => projectObjects(memoryObjects(), contoso))

it.each([
  ["another organization's project", { organization: "fabrikam", project: "shop" }],
  ["another project of the same organization", { organization: "contoso", project: "blog" }],
  ["a project whose ID starts the same", { organization: "contoso", project: "shop2" }]
])("keeps everything apart from %s", async (_name, place) => {
  const objects = memoryObjects()
  const [own, other] = [projectObjects(objects, contoso), projectObjects(objects, place)]
  const run = { ...createRun([]), id: "2026-01-01" }
  await imagesIn(own).write("abc", bytes)
  await imagesIn(own).previews.write("abc", bytes)
  await runsIn(own).saveRun(run)

  expect(await imagesIn(other).read("abc")).toBeNull()
  expect(await imagesIn(other).previews.read("abc")).toBeNull()
  expect(await runsIn(other).loadRun(run.id)).toBeNull()
  expect(await runsIn(other).openRuns(5)).toEqual([])
  expect(await other.list("", 5)).toEqual([])

  // Both can have a run with the same ID, and neither changes the other's.
  await runsIn(other).saveRun({ ...run, title: "Not yours" })

  expect((await runsIn(own).loadRun(run.id))?.title).toBe(run.title)
  expect((await own.list("", 5)).map(({ key }) => key.split("/")[0])).toEqual([
    "branch-runs",
    "images",
    "previews",
    "run-records"
  ])
  await expect(runsIn(other).updateRun("2026-01-02", async (changed) => changed)).rejects.toThrow("doesn’t exist")
})

it("deletes a project's files bit by bit, and no other project's", async () => {
  const objects = memoryObjects()
  const others = ["contoso/shop2/runs/1.json", "contoso/blog/runs/1.json", "fabrikam/shop/runs/1.json"]
  const own = ["contoso/shop/images/a.png", "contoso/shop/runs/1.json", "contoso/shop/runs/2.json"]

  for (const key of [...others, ...own]) {
    await objects.write(key, bytes, { contentType })
  }

  expect(await deleteProjectObjects(objects, contoso, 2)).toBe(true)
  expect(await projectObjects(objects, contoso).list("", 5)).toMatchObject([{ key: "runs/2.json" }])
  expect(await deleteProjectObjects(objects, contoso, 2)).toBe(false)
  expect(await deleteProjectObjects(objects, contoso, 2)).toBe(false)
  expect((await objects.list("", 9)).map(({ key }) => key)).toEqual(others.toSorted())
  await expect(deleteProjectObjects(objects, { ...contoso, project: "" }, 2)).rejects.toThrow("can’t be an ID")
})

it.each(["../blog/runs/1.json", "runs/../../blog/runs/1.json", "./runs/1.json", ".."])(
  "refuses %s, which leads out of the project",
  async (key) => {
    const store = projectObjects(memoryObjects(), contoso)

    await expect(store.has(key)).rejects.toThrow("leads out")
    await expect(store.read(key)).rejects.toThrow("leads out")
    await expect(store.write(key, bytes, { contentType })).rejects.toThrow("leads out")
    await expect(store.list(key, 5)).rejects.toThrow("leads out")
  }
)

it.each(["", "Shop", "a/b", "a-b", "..", "@repo/shop", "a".repeat(21)])("refuses the ID %j", (id) => {
  expect(() => projectObjects(memoryObjects(), { ...contoso, project: id })).toThrow("can’t be an ID")
  expect(() => projectObjects(memoryObjects(), { ...contoso, organization: id })).toThrow("can’t be an ID")
})
