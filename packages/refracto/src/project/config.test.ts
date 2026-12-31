import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { loadConfig } from "./config.ts"

async function createProject(files: Record<string, string>): Promise<string> {
  const directory = await createTemporaryFolder()
  await Promise.all(Object.entries(files).map(([name, content]) => writeFile(path.join(directory, name), content)))

  return directory
}

it("works without a config file", async () => {
  const config = await loadConfig(await createProject({ "package.json": `{ "name": "shop" }` }))

  expect(config).toMatchObject({
    project: "shop",
    modes: { "default@chrome": { viewport: { width: 1280, height: 800 } } },
    accessibility: true,
    runner: { name: "local" }
  })
  expect(config.reporters.map(({ name }) => name)).toEqual(["JSON", "JUnit"])
})

it("reads a TypeScript config and keeps the project's own adapters", async () => {
  const directory = await createProject({
    "refracto.config.ts": `
      const mode: { viewport: { width: number; height: number } } = { viewport: { width: 375, height: 667 } }
      export default { project: "storefront", modes: { mobile: mode }, reporters: [], runner: { name: "my-runner" } }`
  })

  expect(await loadConfig(directory)).toMatchObject({
    project: "storefront",
    modes: { "mobile@chrome": { viewport: { width: 375, height: 667 } } },
    reporters: [],
    runner: { name: "my-runner" }
  })
})

it("inherits the browser list and replaces it per mode without changing Storybook globals", async () => {
  const directory = await createProject({
    "refracto.config.ts": `export default {
      browsers: ["chrome", "firefox"],
      modes: {
        desktop: { viewport: { width: 1200, height: 800 }, globals: { theme: "light" } },
        compact: { viewport: { width: 390, height: 844 }, browsers: ["safari", "edge"] }
      }
    }`
  })

  const { modes } = await loadConfig(directory)
  expect(Object.keys(modes)).toEqual(["desktop@chrome", "desktop@firefox", "compact@safari", "compact@edge"])
  expect(modes["desktop@firefox"]?.globals).toEqual({ theme: "light" })
})

it("keeps a project's own stabilizers, and which built-in ones are off", async () => {
  const directory = await createProject({
    "refracto.config.ts": `
      export default { stabilizers: { videos: false, clock: { beforePicture(): void { document.title = "" } } } }`
  })

  const { stabilizers } = await loadConfig(directory)

  expect(stabilizers).toEqual({ videos: false, clock: { beforePicture: expect.any(Function) } })
})

it.each([
  ["an unknown setting", `{ wokers: 4 }`, "wokers"],
  [
    "an unknown setting of a mode",
    `{ modes: { dark: { viewport: { width: 1, height: 1 }, colourScheme: "dark" } } }`,
    "colourScheme"
  ],
  [
    "an unknown setting of a viewport",
    `{ modes: { dark: { viewport: { width: 1, height: 1, hieght: 1 } } } }`,
    "hieght"
  ],
  [
    "a mode name that can't be part of a story's key",
    `{ modes: { "dark/mobile": { viewport: { width: 1, height: 1 } } } }`,
    "mode name"
  ],
  ["no browsers", `{ browsers: [] }`, "at least one browser"],
  ["an unknown browser", `{ browsers: ["ie"] }`, "browsers"],
  [
    "a repeated browser",
    `{ modes: { dark: { viewport: { width: 1, height: 1 }, browsers: ["edge", "edge"] } } }`,
    "only once"
  ],
  ["no modes at all", `{ modes: {} }`, "at least one mode"],
  ["an adapter that is only a name", `{ runner: "local" }`, "adapter object"],
  [
    "a stabilizer to turn off that doesn't exist",
    `{ stabilizers: { vidoes: false } }`,
    /named "vidoes".* fonts, images, videos,/
  ],
  ["a stabilizer with the name of a built-in one", `{ stabilizers: { videos: {} } }`, "another name"],
  ["an unknown moment of a stabilizer", `{ stabilizers: { clock: { beforeScreenshot() {} } } }`, "beforeScreenshot"],
  [
    "a stabilizer that the browser can't run",
    `{ stabilizers: { clock: { beforePage: (() => {}).bind(null) } } }`,
    "on its own"
  ]
])("explains %s", async (_name, config, message) => {
  const directory = await createProject({ "refracto.config.mjs": `export default ${config}` })

  await expect(loadConfig(directory)).rejects.toThrow(message)
})

it("refuses a second place for pictures, because a farm's machines only know the farm's own", async () => {
  const directory = await createProject({
    "refracto.config.ts": `export default { farm: { name: "a farm", images: {} }, blobs: { name: "elsewhere" } }`
  })

  await expect(loadConfig(directory)).rejects.toThrow("Leave out `blobs`")
})
