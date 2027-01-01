import { readFile } from "node:fs/promises"
import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { reviewPublisher } from "@better-apps/refracto/adapters/reviewPublisher"
import { publishReview } from "@better-apps/refracto/farm/publishReview"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { expect, it, vi, afterEach } from "vite-plus/test"
import { memoryBucket } from "../fixtures/memoryBucket.ts"
import { memoryDatabase } from "../fixtures/memoryDatabase.ts"
import { r2Binding } from "../r2Binding.ts"
import { imageIndex } from "./imageIndex.ts"

const hash = "a".repeat(64)
const key = "images/" + hash + ".png"

async function setup() {
  const db = await memoryDatabase(await readFile(new URL("../../farm-index.sql", import.meta.url), "utf8"))
  const files = r2Binding(memoryBucket())
  const index = imageIndex(db, "/org/project", files)

  return { files, index, db }
}

afterEach(() => {
  vi.restoreAllMocks()
})

it("indexes only stored images, isolates projects and invalidates before deleting", async () => {
  const { files, index, db } = await setup()
  expect(await index.confirm([hash])).toEqual(new Set())
  await files.write(key, new Uint8Array([1]), { contentType: "image/png" })
  expect(await index.confirm([hash])).toEqual(new Set([hash]))
  expect(await imageIndex(db, "/org/other", files).lookup([hash])).toEqual(new Set())
  const head = vi.spyOn(files, "has")
  expect(await index.confirm([hash])).toEqual(new Set([hash]))
  expect(head).not.toHaveBeenCalled()
  expect((await index.publish(() => index.retire([hash]))).status).toBe(409)
  expect(await index.lookup([hash])).toEqual(new Set([hash]))
  expect((await index.retire([hash])).status).toBe(204)
  expect(await index.lookup([hash])).toEqual(new Set())
  expect(await files.has(key)).toBe(false)
})

it("publishes joined results through one request, refuses missing images and preserves immutable pages", async () => {
  const { index, files } = await setup()

  const client = reviewPublisher({
    organization: "org",
    project: "project",
    key: "trusted",
    address: "https://example.test"
  })

  const head = {
    ...createRun([]),
    branch: "feature",
    pullRequest: { number: 1, title: "PR", url: "https://example.test/1" }
  }

  const result = createResult({
    baseline: null,
    outcome: {
      status: "captured",
      visual: { status: "new", image: hash, unstable: false, previous: null },
      accessibility: { status: "off" },
      pictureSize: { width: 12, height: 24 },
      content: null
    }
  })

  async function* read() {
    yield { ...head, results: [result] }
  }

  const mock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init)
    expect(request.headers.get("authorization")).toBe("Bearer trusted")

    return index.publish(() => publishReview(files, request, index.confirm))
  })

  await expect(client.publishReview(head, read)).rejects.toThrow(/409/)
  expect(await runsIn(files).loadRun(head.id)).toBeNull()
  await files.write(key, new Uint8Array([1]), { contentType: "image/png" })
  expect(await client.publishReview(head, read)).toBe(true)
  expect(mock).toHaveBeenCalledTimes(2)
  expect((await runsIn(files).loadRun(head.id))?.pictureSizes).toEqual({ [hash]: [12, 24] })
  expect(await files.write(key, new Uint8Array([2]), { contentType: "image/png", createOnly: true })).toBe(false)
  expect((await files.read(key))?.bytes).toEqual(new Uint8Array([1]))
})
