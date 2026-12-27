import { PNG } from "pngjs"
import { expect, it, vi } from "vite-plus/test"
import { imagesIn } from "../../adapters/objectStorage.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { createRun } from "../../fixtures/results.ts"
import { createPictureFinder } from "./pictures.ts"

it("offers a small copy of pictures that are too wide for a list", async () => {
  const blobs = imagesIn(memoryObjects())
  await blobs.write("wide", PNG.sync.write(new PNG({ width: 1280, height: 8 })))
  await blobs.write("narrow", PNG.sync.write(new PNG({ width: 640, height: 8 })))
  const { find } = createPictureFinder(blobs)

  expect(await find("wide", "#fff")).toMatchObject({ previewUrl: "/api/previews/wide" })
  expect(await find("narrow", "#fff")).not.toHaveProperty("previewUrl")
})

it("puts the project in front of a picture's address", async () => {
  const blobs = imagesIn(memoryObjects())
  await blobs.write("wide", PNG.sync.write(new PNG({ width: 1280, height: 8 })))

  expect(await createPictureFinder(blobs, "/projects/shop").find("wide", "#fff")).toMatchObject({
    url: "/projects/shop/api/pictures/wide",
    previewUrl: "/projects/shop/api/previews/wide"
  })
})

it("reads no picture that a run has the size of", async () => {
  const blobs = imagesIn(memoryObjects())
  await blobs.write("unknown", PNG.sync.write(new PNG({ width: 640, height: 8 })))
  const read = vi.spyOn(blobs, "read")
  const { find, learnSizes } = createPictureFinder(blobs)
  learnSizes({ ...createRun([]), pictureSizes: { known: [1280, 720] } })

  expect(await find("known", "#fff")).toMatchObject({ width: 1280, height: 720 })
  expect(read).not.toHaveBeenCalled()
  expect(await find("unknown", "#fff")).toMatchObject({ width: 640, height: 8 })
})
