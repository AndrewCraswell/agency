import { expect, it } from "vite-plus/test"
import type { FarmObjects } from "./httpObjects.ts"
import { writeBehind } from "./writeBehind.ts"

const PNG = { contentType: "image/png" }

function slowObjects(options: { present?: string[]; broken?: string } = {}) {
  const { broken, present = [] } = options
  const keys = new Set(present)
  const written: string[] = []

  const objects: FarmObjects = {
    name: "slow",
    has: async (key) => keys.has(key),
    read: async () => null,
    async write(key) {
      await new Promise((resolve) => setTimeout(resolve, 5))

      if (key === broken) {
        throw new Error("The disk is full.")
      }

      written.push(key)

      return true
    }
  }

  return { ...writeBehind(objects), written }
}

it("goes on at once, and tells when all files are there", async () => {
  const { objects, whenWritten, written } = slowObjects({ present: ["old"] })

  for (const key of ["old", "a", "b"]) {
    await objects.write(key, new Uint8Array(), PNG)
  }

  expect(written).toEqual([])

  await whenWritten()

  expect(written).toEqual(["a", "b"])
})

it("tells everyone who asks later that a file couldn't be saved", async () => {
  const { objects, whenWritten } = slowObjects({ broken: "a" })
  await objects.write("a", new Uint8Array(), PNG)
  await objects.write("b", new Uint8Array(), PNG)

  await expect(whenWritten()).rejects.toThrow("The disk is full.")
  await expect(whenWritten()).rejects.toThrow("The disk is full.")
})
