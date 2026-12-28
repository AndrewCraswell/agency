import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { buildStorybook, findBuildScript } from "./buildStorybook.ts"

/** These start the real npm, which takes a while on a busy computer. */
const NPM_LIMIT_MS = 30_000

/** Writes a Storybook to the folder that it is told, like the real command. */
const FAKE_BUILD = `
const { mkdirSync, writeFileSync } = require("node:fs")
const folder = process.argv[process.argv.indexOf("--output-dir") + 1]
mkdirSync(folder, { recursive: true })
writeFileSync(folder + "/index.json", process.argv[2])
`

async function createProject(scripts: Record<string, string>) {
  // The space is what people have in their own folders, and what a shell takes for the end of an argument.
  const projectDir = path.join(await createTemporaryFolder(), "my shop")
  await mkdir(projectDir)
  await Promise.all([
    writeFile(path.join(projectDir, "package.json"), JSON.stringify({ name: "shop", scripts })),
    writeFile(path.join(projectDir, "package-lock.json"), "{}"),
    writeFile(path.join(projectDir, "build.cjs"), FAKE_BUILD)
  ])

  return { projectDir, outputDir: path.join(projectDir, ".refracto", "storybook"), buildScript: undefined }
}

it.each([
  ["the usual name", { "build:storybook": "a", "build-storybook": "b" }, "build-storybook"],
  ["one that calls the old command", { docs: "build-storybook -c .storybook" }, "docs"],
  ["a similar name", { build: "vite build", "build:storybook": "storybook build" }, "build:storybook"],
  ["the shortest similar name", { "build:storybook:docs": "a", "build:storybook": "b" }, "build:storybook"],
  ["a longer name when there is no other", { "build-storybook:ci": "a" }, "build-storybook:ci"],
  ["one that runs the build", { "storybook:build": "storybook build -o dist -c .storybook" }, "storybook:build"],
  [
    "the shortest one that runs the build",
    { "storybook-build-staging": "ENV=staging storybook build", "storybook-build": "ENV=production storybook build" },
    "storybook-build"
  ],
  ["one that runs Angular's build", { docs: "ng run shop:build-storybook" }, "docs"],
  ["none that does something else after the build", { docs: "storybook build && node upload.js" }, null],
  ["none that only runs before the build", { "prebuild:storybook": "a", storybook: "storybook dev" }, null]
])("picks %s", (_name, scripts, expected) => {
  expect(findBuildScript(scripts)).toBe(expected)
})

it("takes the script from the config, and says what there is when it doesn't exist", () => {
  const scripts = { "build-storybook": "a", "build:docs": "b" }

  expect(findBuildScript(scripts, "build:docs")).toBe("build:docs")
  expect(() => findBuildScript(scripts, "build:doc")).toThrow(/"build:doc".* It has build-storybook, build:docs\./)
})

it(
  "runs the project's own script, and puts the Storybook where Refracto wants it",
  async () => {
    const options = await createProject({ "build-storybook": "node build.cjs from-the-script" })

    await buildStorybook(options, () => undefined)

    expect(await readFile(path.join(options.outputDir, "index.json"), "utf8")).toBe("from-the-script")
  },
  NPM_LIMIT_MS
)

it(
  "doesn't take the last Storybook for the new one when the script builds somewhere else",
  async () => {
    const options = await createProject({ "build-storybook": "echo" })
    await mkdir(options.outputDir, { recursive: true })
    await writeFile(path.join(options.outputDir, "index.json"), "from the last time")

    await expect(buildStorybook(options, () => undefined)).rejects.toThrow("has to come last")
  },
  NPM_LIMIT_MS
)

it(
  "shows what the script printed when it fails",
  async () => {
    const options = await createProject({ "build-storybook": "node missing.cjs" })

    await expect(buildStorybook(options, () => undefined)).rejects.toThrow(/npm run build-storybook[^]*missing\.cjs/)
  },
  NPM_LIMIT_MS
)
