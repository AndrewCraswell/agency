import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it, vi } from "vite-plus/test"
import { testRecordStore } from "../contract-tests/recordStoreContract.ts"
import type { BaselineScope } from "../contracts/baselines.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { writeFileSafely } from "./files.ts"
import { localFiles } from "./localFiles.ts"

vi.mock(import("./files.ts"), { spy: true })

const scope: BaselineScope = {
  project: "shop",
  branch: "main",
  commit: "abc",
  environment: { id: "windows-a", os: "windows", browser: "chromium", browserVersion: "151" }
}

async function createStore() {
  const directory = await createTemporaryFolder()

  return {
    folder: path.join(directory, "baselines", "windows-a"),
    store: localFiles({ baselines: path.join(directory, "baselines"), runs: path.join(directory, "runs") })
  }
}

testRecordStore("localFiles", async () => (await createStore()).store)

it("writes one sorted line per story, so git can merge approvals from different branches", async () => {
  const { folder, store } = await createStore()
  await store.updateBaselines(scope, [
    { key: "card--plain/default", from: null, to: { image: "b", violations: { zebra: 1, "aria-name": 2 } } },
    { key: "card--large/default", from: null, to: { image: "a", violations: {} } }
  ])

  const text = await readFile(path.join(folder, "card.json"), "utf8")

  expect(text.split("\n").filter((line) => line.includes("image"))).toEqual([
    `    "card--large/default": {"image":"a","violations":{}},`,
    `    "card--plain/default": {"image":"b","violations":{"aria-name":2,"zebra":1}}`
  ])
})

it("leaves no file behind for a component that was removed", async () => {
  const { folder, store } = await createStore()
  const entry = { image: "a", violations: {} }
  const keys = ["button--plain/default", "card--plain/default"]
  await store.updateBaselines(
    scope,
    keys.map((key) => ({ key, from: null, to: entry }))
  )
  await store.updateBaselines(scope, [{ key: "card--plain/default", from: entry, to: null }])

  expect(await readdir(folder)).toEqual(["button.json"])
})

it("takes everything back when one of the files can't be written", async () => {
  const { folder, store } = await createStore()

  const [before, after] = [
    { image: "a", violations: {} },
    { image: "b", violations: {} }
  ]

  await store.updateBaselines(scope, [{ key: "button--plain/default", from: null, to: before }])
  const button = await readFile(path.join(folder, "button.json"), "utf8")

  vi.mocked(writeFileSafely).mockRejectedValueOnce(new Error("Not now"))

  await expect(
    store.updateBaselines(scope, [
      { key: "card--plain/default", from: null, to: after },
      { key: "button--plain/default", from: before, to: after }
    ])
  ).rejects.toThrow("Not now")
  expect(await readFile(path.join(folder, "button.json"), "utf8")).toBe(button)
  expect(await readdir(folder)).toEqual(["button.json"])
})

it("names the file when a merge conflict left the baselines unreadable", async () => {
  const { folder, store } = await createStore()
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, "card.json"), "<<<<<<< HEAD\n{}")

  await expect(store.loadBaselines(scope)).rejects.toThrow(path.join("windows-a", "card.json"))
})
