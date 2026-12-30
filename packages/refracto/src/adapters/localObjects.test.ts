import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { testObjectStore } from "../contract-tests/objectStoreContract.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { localObjects } from "./localObjects.ts"

testObjectStore("localObjects", async () => localObjects(await createTemporaryFolder()))

it("doesn't list the files that are only there while someone writes another one", async () => {
  const folder = await createTemporaryFolder()
  await mkdir(path.join(folder, "runs"))
  await Promise.all(
    ["1.json", "1.json.lock", "2.json.abc.tmp"].map((name) => writeFile(path.join(folder, "runs", name), "{}"))
  )

  expect((await localObjects(folder).list("runs/", 5)).map(({ key }) => key)).toEqual(["runs/1.json"])
})
