import { PNG } from "pngjs"
import { expect, it } from "vitest"
import { imagesIn } from "../../adapters/objectStorage.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { createPictureFinder } from "./pictures.ts"

it("offers a small copy of pictures that are too wide for a list", async () => {
  const blobs = imagesIn(memoryObjects())
  await blobs.write("wide", PNG.sync.write(new PNG({ width: 1280, height: 8 })))
  await blobs.write("narrow", PNG.sync.write(new PNG({ width: 640, height: 8 })))
  const findPicture = createPictureFinder(blobs)

  expect(await findPicture("wide", "#fff")).toMatchObject({ previewUrl: "/api/previews/wide" })
  expect(await findPicture("narrow", "#fff")).not.toHaveProperty("previewUrl")
})
