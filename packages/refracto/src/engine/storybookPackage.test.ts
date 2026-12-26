import { rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it, vi } from "vite-plus/test"
import { createIndex, writeBuild } from "../fixtures/fakeStorybook.ts"
import { packStorybook, unpackStorybook } from "./storybookPackage.ts"

const createBuild = () =>
  writeBuild({
    "index.json": createIndex([{ id: "button" }]),
    "iframe.html": "the page",
    "assets/button-a1b2c3d4.js": "the button",
    "assets/button-a1b2c3d4.js.map": "its source map",
    "sb-addons/docs/manager.js": "an add-on",
    "sb-manager/runtime.js": "Storybook's window",
    "preview-stats.json": "what the bundler says"
  })

const decode = (bytes: Uint8Array | null) => bytes && new TextDecoder().decode(bytes)

it("gives a machine what every page needs, and the rest only when a page asks for it", async () => {
  const build = await createBuild()
  const { bytes, later, siteFiles } = await packStorybook(build, build)
  const readLater = vi.fn<typeof later.pack>(later.pack)
  const storybook = await unpackStorybook(bytes, readLater)
  const read = async (file: string) => decode(await storybook.readSiteFile(file))

  expect(siteFiles).toEqual(["assets/button-a1b2c3d4.js", "iframe.html", "index.json"])
  expect([...storybook.siteFiles.keys()]).toEqual(siteFiles)
  expect(await read("assets/button-a1b2c3d4.js")).toBe("the button")
  expect(await read("missing.js")).toBeNull()
  expect(readLater).not.toHaveBeenCalled()

  const files = [
    "assets/button-a1b2c3d4.js.map",
    "preview-stats.json",
    "sb-addons/docs/manager.js",
    "sb-manager/runtime.js"
  ]

  expect(await Promise.all(files.map(read))).toEqual([
    "its source map",
    "what the bundler says",
    "an add-on",
    "Storybook's window"
  ])
  expect(readLater).toHaveBeenCalledOnce()
})

it("gives the rest another name when its content changes, and the same files the same bytes", async () => {
  const build = await createBuild()
  const before = await packStorybook(build, build)
  await writeFile(path.join(build, "assets/button-a1b2c3d4.js.map"), "another map")
  const after = await packStorybook(build, build)

  expect(after.bytes).toEqual(before.bytes)
  expect(after.later.name).not.toBe(before.later.name)
  expect((await packStorybook(build, build)).later.name).toBe(after.later.name)
})

it("packs a Storybook that has no other files", async () => {
  const build = await writeBuild({ "index.json": createIndex([{ id: "button" }]), "iframe.html": "the page" })
  const { bytes, later } = await packStorybook(build, build)
  await rm(build, { recursive: true })
  const storybook = await unpackStorybook(bytes, later.pack)

  expect(decode(await storybook.readSiteFile("iframe.html"))).toBe("the page")
  expect(await storybook.readSiteFile("app.js.map")).toBeNull()
})
