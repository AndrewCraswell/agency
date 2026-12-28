import { testObjectStore } from "@better-apps/refracto/contract-tests/objectStoreContract"
import { expect, it } from "vite-plus/test"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { r2Binding } from "./r2Binding.ts"

testObjectStore("r2Binding", async () => r2Binding(memoryBucket()))

it("deletes more objects than R2 takes at once, and nothing else", async () => {
  const store = r2Binding(memoryBucket())
  const keys = Array.from({ length: 1001 }, (_, index) => `old/${index}`)

  for (const key of ["kept", ...keys]) {
    await store.write(key, new Uint8Array(), { contentType: "text/plain" })
  }

  await store.delete([...keys, "nowhere"])

  expect(await store.list("", 5)).toMatchObject([{ key: "kept" }])
})
