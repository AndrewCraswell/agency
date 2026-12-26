import { expect, it, vi } from "vite-plus/test"
import { answerObject } from "./answerObject.ts"
import { httpObjects, type FarmObjects } from "./httpObjects.ts"

const key = "files/a"
const options = { contentType: "image/png" }

/** Reaches a store the way that a machine does. */
function reach(objects: Partial<FarmObjects>) {
  const store: FarmObjects = {
    name: "store",
    has: async () => false,
    read: async () => null,
    write: async () => true,
    ...objects
  }

  return httpObjects("farm", async (path, request) => {
    return (await answerObject(store, new Request(`http://farm${path}`, request)))!
  })
}

it("saves a file", async () => {
  const write = vi.fn<FarmObjects["write"]>(async () => true)

  await expect(reach({ write }).write(key, Buffer.from("a"), options)).resolves.toBe(true)
  expect(write).toHaveBeenCalledWith(key, new Uint8Array(Buffer.from("a")), { ...options, isImmutable: true })
})

it("says so when the store refuses a file", async () => {
  const objects = reach({ write: async () => false })

  await expect(objects.write(key, Buffer.from("a"), options)).rejects.toThrow("It answered with 403.")
})

it("tells a file that isn't there from one that can't be read", async () => {
  await expect(reach({}).read(key)).resolves.toBeNull()
  await expect(reach({}).has(key)).resolves.toBe(false)
})
