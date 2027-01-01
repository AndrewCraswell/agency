import { writeFile } from "node:fs/promises"
import path from "node:path"
import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectFiles } from "@better-apps/refracto/adapters/projectObjects"
import { publishing } from "@better-apps/refracto/adapters/publishing"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { hashBytes } from "@better-apps/refracto/hash"
import { afterEach, expect, it, vi } from "vite-plus/test"
import { loadConfig } from "../../refracto/src/project/config.ts"
import { dashboardPublisher } from "../../refracto/src/project/dashboardPublisher.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { r2Binding } from "./r2Binding.ts"
import { storybooksIn } from "./storybooksIn.ts"

const target = {
  organization: "team",
  project: "shop",
  repository: "ada/shop",
  repositoryId: "74",
  folder: "apps/shop"
}

const address = "https://app.example/projects/shop"
const run = "2026-12-01T10-15-20-123-1Z"
const publisher = { host: "github.com", path: "ada/shop", id: "74" }

function connect() {
  const bucket = r2Binding(memoryBucket())

  const answer = publishing(
    "https://app.example",
    bucket,
    async (id) => (id === "shop" ? target : null),
    undefined,
    async (token, audience, purpose) =>
      token === "valid" && audience === address && purpose === "publish" ? publisher : null
  )

  return { answer, objects: projectFiles(bucket, target) }
}

afterEach(() => vi.unstubAllGlobals())

it("publishes and reopens a run, images and Storybook using only a GitHub proof", async () => {
  const { answer, objects } = connect()
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    expect(init.redirect).toBe("error")

    return (await answer(new Request(url, init))) ?? new Response(null, { status: 404 })
  })
  const folder = await createTemporaryFolder()
  await writeFile(path.join(folder, "package.json"), '{"name":"shop"}')
  await writeFile(path.join(folder, "index.html"), "<h1>Hello</h1>")
  const config = await loadConfig(folder)
  config.records.publishReview = async () => true
  const remote = dashboardPublisher(address, target.folder, run, async () => "valid")(config)
  expect(remote.records.publishReview).toBeUndefined()
  const bytes = new Uint8Array([1, 2, 3])
  const hash = hashBytes(bytes)
  expect(await remote.records.openRun(run)).toBeNull()
  await remote.blobs.write(hash, bytes)
  expect(await imagesIn(objects).read(hash)).toEqual(bytes)
  expect(await remote.blobs.read(hash, 2)).toEqual(bytes.slice(0, 2))
  expect((await remote.blobs.inventory?.())?.(hash)).toBe(true)
  await remote.storybooks?.save(run, folder, 42)
  expect(await storybooksIn(objects).has(run)).toBe(true)
  expect(await objects.has("published-storybooks/42/" + run)).toBe(true)
  const record = { ...createRun([createResult()]), id: run }
  await remote.records.saveRun(record)
  expect(await runsIn(objects).loadRun(run)).toMatchObject({ id: run, results: [{ storyId: "button--primary" }] })
  expect(await remote.records.loadRun(run)).toMatchObject({ id: run, commit: "abc" })
  await expect(remote.records.saveRun({ ...record, commit: "rewrite" })).rejects.toThrow("409")
})

it("rejects other repositories, project paths, folders and keys before storing anything", async () => {
  const bucket = r2Binding(memoryBucket())

  const answer = publishing(
    "https://app.example",
    bucket,
    async (id) => (id === "shop" ? target : null),
    undefined,
    async (token) => (token === "valid" ? publisher : { ...publisher, id: "75" })
  )

  const ask = async (token: string, key: string, folder = target.folder, base = address) => {
    const url = new URL(base + "/api/publish")
    url.search = new URLSearchParams({
      key,
      folder,
      run,
      options: JSON.stringify({ contentType: "image/png" })
    }).toString()

    return (
      await answer(
        new Request(url, { method: "PUT", headers: token ? { authorization: "Bearer " + token } : {}, body: "test" })
      )
    )?.status
  }

  const image = "images/" + hashBytes("test") + ".png"
  expect(await ask("", image)).toBe(401)
  expect(await ask("other", image)).toBe(403)
  expect(await ask("valid", image, "apps/blog")).toBe(403)
  expect(await ask("valid", image, target.folder, "https://app.example/projects/other")).toBe(403)
  expect(await ask("valid", "../shop/" + image)).toBe(403)
  expect(await ask("valid", "run-records/unrelated.json")).toBe(403)
  expect(await bucket.list("", 10)).toEqual([])
})

it("lets a capture job discover its farm without granting it publishing access", async () => {
  const bucket = r2Binding(memoryBucket())
  const farm = "https://farm.example"

  const answer = publishing(
    "https://app.example",
    bucket,
    async (id) => (id === "shop" ? target : null),
    farm,
    async (proof, audience, purpose) =>
      proof === "runner" && audience === address && purpose === "capture" ? publisher : null
  )

  const ask = (route: string, method = "GET") =>
    answer(
      new Request(address + "/api/" + route + "?folder=apps/shop&run=" + run, {
        method,
        headers: { authorization: "Bearer runner" }
      })
    )

  expect(await (await ask("capture"))?.json()).toEqual({ organization: "team", project: "shop", address: farm })
  expect((await ask("capture", "PUT"))?.status).toBe(405)
  expect((await ask("publish", "PUT"))?.status).toBe(403)
  expect(await bucket.list("", 10)).toEqual([])
})
