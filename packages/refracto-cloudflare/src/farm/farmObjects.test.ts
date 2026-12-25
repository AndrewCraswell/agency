import { hashBytes } from "@better-apps/refracto/hash"
import { expect, it } from "vite-plus/test"
import { memoryBucket } from "../fixtures/memoryBucket.ts"
import { r2Binding } from "../r2Binding.ts"
import { farmObjects } from "./farmObjects.ts"

const png = Buffer.from("picture")
const options = { contentType: "image/png", isImmutable: true }
const pictureKey = `images/${hashBytes(png)}.png`

it("keeps a picture only under the hash of its own content", async () => {
  const objects = farmObjects(r2Binding(memoryBucket()))

  expect(await objects.write(pictureKey, Buffer.from("another picture"), options)).toBe(false)
  expect(await objects.has(pictureKey)).toBe(false)
  expect(await objects.write(pictureKey, png, options)).toBe(true)
  expect((await objects.read(pictureKey))?.bytes).toEqual(new Uint8Array(png))
})

it("never replaces a file that is already there", async () => {
  const objects = farmObjects(r2Binding(memoryBucket()))
  const preview = `previews/${hashBytes(png)}.webp`
  await objects.write(preview, Buffer.from("first"), options)
  await objects.write(preview, Buffer.from("second"), options)

  expect(Buffer.from((await objects.read(preview))!.bytes).toString()).toBe("first")
})

it.each(["runs/latest.json", "images/../runs/latest.json", "files/program", "storybooks/1/index.html"])(
  "keeps %s out of reach",
  async (key) => {
    const everything = r2Binding(memoryBucket())
    await everything.write(key, png, { contentType: "text/plain" })
    const objects = farmObjects(everything)

    expect(await objects.has(key)).toBe(false)
    expect(await objects.read(key)).toBeNull()
    expect(await objects.write(key, Buffer.from("changed"), options)).toBe(false)
  }
)
