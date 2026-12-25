import { createHash } from "node:crypto"
import { describe, expect, it } from "vite-plus/test"
import type { BlobStore } from "../contracts/blobStore.ts"

/** Checks the promises that every blob store makes. */
export function testBlobStore(name: string, createStore: () => Promise<BlobStore>): void {
  const bytes = new Uint8Array([137, 80, 78, 71, 0, 255])
  const hash = createHash("sha256").update(bytes).digest("hex")

  describe(`${name} as a blob store`, () => {
    it("returns the same bytes that were written", async () => {
      const store = await createStore()
      await store.write(hash, bytes)

      expect(new Uint8Array((await store.read(hash)) ?? [])).toEqual(bytes)
    })

    it("returns null for a hash it doesn't have", async () => {
      const store = await createStore()

      expect(await store.read(hash)).toBeNull()
    })

    it("accepts the same blob from several workers at once", async () => {
      const store = await createStore()
      await Promise.all(Array.from({ length: 8 }, () => store.write(hash, bytes)))

      expect(new Uint8Array((await store.read(hash)) ?? [])).toEqual(bytes)
    })

    it("keeps an image apart from its small copy, if it stores those", async () => {
      const store = await createStore()
      const preview = new Uint8Array([82, 73, 70, 70])
      await store.previews?.write(hash, preview)

      expect(await store.read(hash)).toBeNull()

      await store.write(hash, bytes)

      expect(new Uint8Array((await store.read(hash)) ?? [])).toEqual(bytes)
      expect(store.previews && new Uint8Array((await store.previews.read(hash)) ?? [])).toEqual(
        store.previews && preview
      )
    })
  })
}
