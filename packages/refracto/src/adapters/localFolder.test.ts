import { readdir } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { testBlobStore } from "../contract-tests/blobStoreContract.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { localFolder } from "./localFolder.ts"

testBlobStore("localFolder", async () => localFolder(await createTemporaryFolder()))

it("leaves only finished PNG files behind", async () => {
  const directory = await createTemporaryFolder()
  const store = localFolder(directory)
  await Promise.all(Array.from({ length: 8 }, () => store.write("abcdef", new Uint8Array([1]))))

  expect(await readdir(path.join(directory, "ab"))).toEqual(["abcdef.png"])
})
