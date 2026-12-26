import { expect, it } from "vite-plus/test"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { waitForObject } from "./waitForObject.ts"

it("waits for a file that arrives later", async () => {
  const objects = memoryObjects()
  let hasArrived = false

  const waiting = waitForObject(objects, "files/program").then(() => hasArrived)
  setTimeout(() => {
    hasArrived = true
    void objects.write("files/program", new Uint8Array([1]), { contentType: "text/plain" })
  }, 50)

  expect(await waiting).toBe(true)
})

it("gives up when the file doesn't come", async () => {
  await expect(waitForObject(memoryObjects(), "files/program", 1)).rejects.toThrow("The upload of files/program took")
})
