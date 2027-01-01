import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { PNG } from "pngjs"
import sharp from "sharp"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { imagesIn } from "../adapters/objectStorage.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { hashBytes } from "../hash.ts"
import { pictureType, PICTURE_HEADER_BYTES, readPictureSize } from "../pngSize.ts"
import { baselineImages } from "./baselineImages.ts"
import { createComparisonPool } from "./comparisonPool.ts"
import { measurePictures, pictureMeasurements } from "./measurePictures.ts"
import { exportPng, readPng } from "./pngFiles.ts"

function picture(red: number, width = 130, height = 85) {
  const image = new PNG({ width, height })
  image.data.fill(255)
  image.data[0] = red
  // A hidden color must survive even when alpha is zero.
  image.data[4] = 23
  image.data[7] = 0

  return PNG.sync.write(image)
}

const original = picture(255)
const changed = picture(0)
const image = hashBytes(original)
const masked = hashBytes(changed)
const baseline = { image, ignored: { image: masked, areas: [] }, violations: {} }
const result = createResult({ baseline })

const load = async () => ({
  environment: createRun([]).environment,
  createdAt: "",
  entries: { [result.key]: baseline }
})

it("publishes a new baseline and a reused PR capture once, keeping the hash, dimensions and hidden colors", async () => {
  const objects = memoryObjects()
  const blobs = imagesIn(objects)
  await blobs.write(masked, changed)
  const writes = vi.spyOn(objects, "write")
  const main = await baselineImages(blobs, { branch: "main" }, load)
  await main.blobs.write(image, original)
  const sizes = await measurePictures([result], pictureMeasurements(main.blobs, main.onPng))
  expect(sizes.pictureSizes).toMatchObject({ [image]: [130, 85], [masked]: [130, 85] })
  expect(writes).toHaveBeenCalledTimes(2)
  expect(writes.mock.calls[1]?.[2]).toMatchObject({ replaces: expect.any(String), contentType: "image/webp" })

  const webp = (await blobs.read(image))!
  const other = (await blobs.read(masked))!
  expect(pictureType(webp)).toBe("image/webp")
  expect(pictureType(other)).toBe("image/webp")
  expect(webp.length).toBeLessThan(original.length)
  expect(readPictureSize(webp.subarray(0, PICTURE_HEADER_BYTES))).toEqual({ width: 130, height: 85 })
  expect(readPictureSize(webp.subarray(0, PICTURE_HEADER_BYTES - 1))).toBeNull()
  expect(readPng((await exportPng(webp))!).data.equals(readPng(original).data)).toBe(true)

  const pool = createComparisonPool(1)
  onTestFinished(() => pool.close())
  await expect(pool.compare(webp, original)).resolves.toEqual({ status: "same" })
  await expect(pool.compare(webp, changed)).resolves.toMatchObject({ status: "different", differentPixels: 1 })
  await expect(pool.compare(webp, other, [[0, 0, 1, 1]])).resolves.toEqual({ status: "same" })
  await expect(pool.compare(webp.subarray(0, 24), original)).rejects.toThrow("WebP")

  const again = await baselineImages(blobs, { branch: "main" }, load)
  await measurePictures([result], pictureMeasurements(again.blobs, again.onPng))
  expect(writes).toHaveBeenCalledTimes(2)
})

it("keeps PR, untrusted and unapproved captures as PNGs", async () => {
  const blobs = imagesIn(memoryObjects())
  const lookup = vi.fn<typeof load>(load)

  for (const origin of [
    {},
    { branch: "feature" },
    { branch: "main", pullRequest: { number: 1, title: "PR", url: "" } }
  ]) {
    const publisher = await baselineImages(blobs, origin, lookup)
    expect(publisher.blobs).toBe(blobs)
    expect(publisher.onPng).toBeUndefined()
  }

  expect(lookup).not.toHaveBeenCalled()
  const main = await baselineImages(blobs, { branch: "main" }, load)
  const candidate = picture(128)
  const hash = hashBytes(candidate)
  await main.blobs.write(hash, candidate)
  await measurePictures(
    [createResult({ baseline: { image: hash, violations: {} } })],
    pictureMeasurements(main.blobs, main.onPng)
  )
  expect(await blobs.read(hash)).toEqual(candidate)
})

it("keeps an approved capture wider than the WebP limit as PNG", async () => {
  const blobs = imagesIn(memoryObjects())
  const png = picture(0, 16_384, 1)
  const hash = hashBytes(png)

  const main = await baselineImages(blobs, { branch: "master" }, async () => ({
    ...(await load()),
    entries: { wide: { image: hash, violations: {} } }
  }))

  await main.blobs.write(hash, png)
  expect(await blobs.read(hash)).toEqual(png)
})

it("keeps the original channel values when the source PNG declares a different gamma", async () => {
  const source = new PNG({ width: 64, height: 64 })
  source.data.fill(168)
  source.gamma = 1
  const png = PNG.sync.write(source)
  const hash = hashBytes(png)
  const blobs = imagesIn(memoryObjects())

  const main = await baselineImages(blobs, { branch: "main" }, async () => ({
    ...(await load()),
    entries: { sample: { image: hash, violations: {} } }
  }))

  await main.blobs.write(hash, png)
  const stored = (await blobs.read(hash))!
  expect(pictureType(stored)).toBe("image/webp")
  expect(readPng((await exportPng(stored))!).data.equals(source.data)).toBe(true)
})

const nativeFile = fileURLToPath(new URL("../../dist/native/encode-linux-x64.node", import.meta.url))

it.runIf(process.platform === "linux" && process.arch === "x64" && existsSync(nativeFile))(
  "encodes four PNGs concurrently with the native publisher and rejects invalid input without losing the next job",
  async () => {
    const encode: (png: Uint8Array, quality: number, effort: number) => Promise<Buffer> = createRequire(
      import.meta.url
    )(nativeFile)

    const samples = [original, changed, picture(31, 97, 63), picture(155, 513, 27)]
    const encoded = await Promise.all(samples.map((png) => encode(new Uint8Array(png), 56, 1)))

    for (const [index, png] of samples.entries()) {
      expect(encoded[index]).toEqual(
        await sharp(png).webp({ lossless: true, quality: 56, effort: 1, exact: true }).toBuffer()
      )
      expect(readPng((await exportPng(encoded[index]!))!).data.equals(readPng(png).data)).toBe(true)
    }

    await expect(encode(original.subarray(0, 24), 56, 1)).rejects.toThrow("PNG")
    expect(() => encode(original, 56, 7)).toThrow("WebP settings")
    expect(await encode(original, 56, 1)).toEqual(encoded[0])
  }
)
