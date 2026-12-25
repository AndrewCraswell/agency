import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { testRecordStore } from "../contract-tests/recordStoreContract.ts"
import type { BaselineScope } from "../contracts/baselines.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { localFiles } from "./localFiles.ts"

const scope: BaselineScope = {
  project: "shop",
  branch: "main",
  commit: "abc",
  environment: { id: "windows-a", os: "windows", browser: "chromium", browserVersion: "151" }
}

async function createStore() {
  const directory = await createTemporaryFolder()

  return {
    file: path.join(directory, "baselines", "windows-a.json"),
    store: localFiles({ baselines: path.join(directory, "baselines"), runs: path.join(directory, "runs") })
  }
}

testRecordStore("localFiles", async () => (await createStore()).store)

it("writes one sorted line per story, so git can merge approvals from different branches", async () => {
  const { file, store } = await createStore()
  await store.updateBaselines(scope, [
    { key: "card/default", from: null, to: { image: "b", violations: { zebra: 1, "aria-name": 2 } } },
    { key: "button/default", from: null, to: { image: "a", violations: {} } }
  ])

  expect((await readFile(file, "utf8")).split("\n").filter((line) => line.includes("image"))).toEqual([
    `    "button/default": {"image":"a","violations":{}},`,
    `    "card/default": {"image":"b","violations":{"aria-name":2,"zebra":1}}`
  ])
})

it("names the file when a merge conflict left the baselines unreadable", async () => {
  const { file, store } = await createStore()
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, "<<<<<<< HEAD\n{}")

  await expect(store.loadBaselines(scope)).rejects.toThrow("windows-a.json")
})
