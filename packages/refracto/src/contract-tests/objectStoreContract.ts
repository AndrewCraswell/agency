import { describe, expect, it } from "vite-plus/test"
import type { ObjectStore } from "../contracts/objectStore.ts"

const contentType = "text/plain"
const encode = (text: string) => new TextEncoder().encode(text)

async function readText(store: ObjectStore, key: string): Promise<string | null> {
  const stored = await store.read(key)

  return stored && new TextDecoder().decode(stored.bytes)
}

/** Checks the promises that every object store makes. */
export function testObjectStore(name: string, createStore: () => Promise<ObjectStore>): void {
  describe(`${name} as an object store`, () => {
    it("returns what was saved last", async () => {
      const store = await createStore()

      expect(await store.has("a/one.txt")).toBe(false)
      expect(await store.read("a/one.txt")).toBeNull()
      expect(await store.write("a/one.txt", encode("first"), { contentType })).toBe(true)
      expect(await store.write("a/one.txt", encode("second"), { contentType, isImmutable: true })).toBe(true)
      expect(await store.has("a/one.txt")).toBe(true)
      expect(await readText(store, "a/one.txt")).toBe("second")
    })

    it("replaces an object only while it still has the version that was read", async () => {
      const store = await createStore()
      await store.write("run.txt", encode("first"), { contentType })
      const { version } = (await store.read("run.txt"))!

      expect(await store.write("run.txt", encode("second"), { contentType, replaces: version })).toBe(true)
      expect(await store.write("run.txt", encode("too late"), { contentType, replaces: version })).toBe(false)
      expect(await readText(store, "run.txt")).toBe("second")
    })

    it("lists a folder in the order of its names, with each object's version", async () => {
      const store = await createStore()

      expect(await store.list("runs/", 5)).toEqual([])

      for (const key of ["runs/3.txt", "runs/1.txt", "other/0.txt", "runs/2.txt"]) {
        await store.write(key, encode(key), { contentType })
      }

      const listed = await store.list("runs/", 5)

      expect(listed.map(({ key }) => key)).toEqual(["runs/1.txt", "runs/2.txt", "runs/3.txt"])
      expect((await store.list("runs/", 2)).map(({ key }) => key)).toEqual(["runs/1.txt", "runs/2.txt"])
      expect(listed[0]?.version).toBe((await store.read("runs/1.txt"))?.version)
    })

    it("lists what comes after a name, whether there is such an object or not", async () => {
      const store = await createStore()

      for (const key of ["runs/1.txt", "runs/2.txt", "runs/3.txt", "runs/5.txt", "steps/1.txt"]) {
        await store.write(key, encode(key), { contentType })
      }

      const listAfter = async (after: string, limit = 5) =>
        (await store.list("runs/", limit, after)).map(({ key }) => key)

      expect(await listAfter("runs/2.txt")).toEqual(["runs/3.txt", "runs/5.txt"])
      expect(await listAfter("runs/2.txt", 1)).toEqual(["runs/3.txt"])
      expect(await listAfter("runs/4.txt")).toEqual(["runs/5.txt"])
      expect(await listAfter("runs/5.txt")).toEqual([])
    })
  })
}
