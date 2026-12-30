import { readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { createFakeStorybook } from "@better-apps/refracto/fixtures/fakeStorybook"
import { expect, it } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

/** Copies a Storybook that is already built, instead of building one. */
const createBuild = (source: string) => `
import { cp } from "node:fs/promises"

await cp(${JSON.stringify(source)}, process.argv.at(-1), { recursive: true })
`

it("remembers which run the saved Storybook is from", { timeout: 240_000 }, async () => {
  const project = await createRunProject()
  const storybook = await createFakeStorybook({ card: `root.innerHTML = "<h1>Card</h1>"` })
  const inProject = (...parts: string[]) => path.join(project.directory, ...parts)
  const readSavedRun = () => readFile(inProject(".refracto", "storybook", "refracto-run.txt"), "utf8").catch(() => null)
  await writeFile(inProject("package.json"), `{ "name": "shop", "scripts": { "build-storybook": "node build.mjs" } }`)
  await writeFile(inProject("build.mjs"), createBuild(storybook))
  await writeFile(inProject("refracto.config.mjs"), "export default { accessibility: false }")

  // With `toEqual`, the log has the whole output if this ever ends without a run.
  expect(await project.refracto("run")).toEqual({ code: 1, output: expect.stringContaining("1 result: 1 new.") })

  const built = await project.loadLatestRun()

  expect(await readSavedRun()).toBe(built?.id)

  await project.refracto("run", "--build-dir", storybook)

  // It has to end by itself, although it can serve a Storybook until someone stops it.
  expect(await project.refracto("open", "--storybook", "--no-browser")).toEqual({
    code: 2,
    output: expect.stringContaining("belongs to an older run")
  })

  expect((await project.loadLatestRun())?.id).not.toBe(built?.id)
  expect(await readSavedRun()).toBe(built?.id)

  // A build that fails may have replaced some of the files already.
  await rm(storybook, { recursive: true })
  expect(await project.refracto("run")).toMatchObject({ code: 2 })

  expect(await readSavedRun()).toBeNull()
})
