import { mkdir, readdir, readFile, symlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { PNG } from "pngjs"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { diff, type DiffFlags } from "./diff.ts"

const RED = [255, 0, 0, 255]

/** Draws a white picture with a black rectangle, which starts at this distance from the left. */
function draw(width: number, height: number, left = 10): Buffer {
  const picture = new PNG({ width, height })
  picture.data.fill(255)

  for (let y = 20; y < 30; y += 1) {
    const start = (y * width + left) * 4

    for (let pixel = start; pixel < start + 10 * 4; pixel += 4) {
      picture.data.fill(0, pixel, pixel + 3)
    }
  }

  return PNG.sync.write(picture)
}

/** Runs the command in a folder that has only these files. */
async function compare(files: Record<string, Uint8Array | string>, flags: DiffFlags = {}) {
  const folder = await createTemporaryFolder()
  await Promise.all(Object.entries(files).map(([name, content]) => writeFile(path.join(folder, name), content)))
  await mkdir(path.join(folder, "folder"))
  const startFolder = process.cwd()
  process.chdir(folder)
  onTestFinished(() => process.chdir(startFolder))
  const write = vi.spyOn(process.stdout, "write").mockClear().mockReturnValue(true)
  onTestFinished(() => write.mockRestore())

  return {
    run: (before = "old.png", after = "new.png") => diff(before, after, flags),
    readOutput: () => stripVTControlCharacters(write.mock.calls.map(([text]) => String(text)).join("")),
    readPixel: async (file: string, x: number, y: number) => {
      const { data, width } = PNG.sync.read(await readFile(file))
      const start = (y * width + x) * 4

      return [...data.subarray(start, start + 4)]
    },
    listFiles: async () => (await readdir(folder)).toSorted()
  }
}

it("says that pictures are the same, and saves no difference", async () => {
  const { listFiles, readOutput, run } = await compare({ "old.png": draw(100, 50), "new.png": draw(100, 50) })

  expect(await run()).toBe(0)
  expect(readOutput()).toBe("Same: no difference that anyone could see.\n")
  expect(await listFiles()).toEqual(["folder", "new.png", "old.png"])
})

it("says how much differs, and saves the changes in red next to the newer picture", async () => {
  const { listFiles, readOutput, readPixel, run } = await compare({
    "old.png": draw(100, 50),
    "new.png": draw(100, 50, 60)
  })

  expect(await run()).toBe(1)
  expect(readOutput()).toBe("Different: 200 pixels differ (4.00%).\nDifference: new.difference.png\n")
  expect(await listFiles()).toEqual(["folder", "new.difference.png", "new.png", "old.png"])
  expect(await readPixel("new.difference.png", 65, 25)).toEqual(RED)
  expect(await readPixel("new.difference.png", 40, 25)).not.toEqual(RED)
})

it("prints the difference of pictures with other sizes for a script, and saves it where the script says", async () => {
  const files = { "old.png": draw(100, 50), "new.png": draw(100, 80) }
  const { readOutput, readPixel, run } = await compare(files, { json: true, output: "results/header.png" })

  expect(await run()).toBe(1)
  expect(JSON.parse(readOutput())).toEqual({
    status: "different",
    share: 0.375,
    sizeChanged: true,
    areas: [[0, 50, 100, 30]],
    difference: "results/header.png"
  })
  expect(await readPixel("results/header.png", 99, 79)).toEqual(RED)
})

it("prints the same fields when nothing differs", async () => {
  const { readOutput, run } = await compare({ "old.png": draw(100, 50), "new.png": draw(100, 50) }, { json: true })

  expect(await run()).toBe(0)
  expect(JSON.parse(readOutput())).toEqual({
    status: "same",
    share: 0,
    sizeChanged: false,
    areas: [],
    difference: null
  })
})

it.each([
  ["there is no such file", "typo.png", "There is no file typo.png."],
  ["it is a folder", "folder", "folder is a folder, not a picture."],
  ["it is another kind of file", "photo.jpg", "photo.jpg isn't a PNG file. Refracto can only compare those."],
  ["it is empty", "empty.png", "empty.png isn't a PNG file. Refracto can only compare those."],
  ["it was cut off", "half.png", /^half\.png is damaged: ./]
])("refuses a picture when %s, and names it", async (_reason, file, message) => {
  const picture = draw(100, 50)
  const half = picture.subarray(0, picture.length / 2)
  const files = { "good.png": picture, "photo.jpg": "\u00FF\u00D8\u00FF", "empty.png": "", "half.png": half }
  const { readOutput, run } = await compare(files)

  await expect(run("good.png", file)).rejects.toThrow(message)
  await expect(run(file, "good.png")).rejects.toThrow(message)
  expect(readOutput()).toBe("")
})

it.each(["./old.png", "linked/old.png"])("never replaces a picture that it compares with %s", async (output) => {
  const old = draw(100, 50)
  const { run } = await compare({ "old.png": old, "new.png": draw(100, 50, 60) }, { output })
  // Windows only lets everyone create this kind of link.
  await symlink(process.cwd(), "linked", "junction")

  await expect(run()).rejects.toThrow(`The difference can't replace ${output}`)
  expect(await readFile("old.png")).toEqual(old)
})

it("says when it can't save the difference", async () => {
  const { run } = await compare({ "old.png": draw(100, 50), "new.png": draw(100, 50, 60) }, { output: "folder" })

  await expect(run()).rejects.toThrow("The difference can't be saved as folder: ")
})
