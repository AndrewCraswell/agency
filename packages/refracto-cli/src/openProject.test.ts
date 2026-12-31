import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { expect, it, onTestFinished } from "vite-plus/test"
import { openProject } from "./openProject.ts"

/** The version that this command line works with. */
const FITTING = 3

/** Goes to a new project. With `exports`, it has its own Refracto. */
async function enterProject(exports?: Record<string, string>, version = FITTING) {
  const startFolder = process.cwd()
  const directory = await createTemporaryFolder()

  if (exports) {
    const refracto = path.join(directory, "node_modules", "@better-apps", "refracto")
    await mkdir(refracto, { recursive: true })
    await writeFile(path.join(refracto, "package.json"), JSON.stringify({ type: "module", exports }))
    await writeFile(
      path.join(refracto, "project.js"),
      `export const PROJECT_API = ${version}\nexport const isFromProject = true\n`
    )
  }

  process.chdir(directory)
  onTestFinished(() => process.chdir(startFolder))
}

it("uses the Refracto of the project, not the one next to the command line", async () => {
  await enterProject({ "./project": "./project.js" })

  expect(await openProject()).toMatchObject({ isFromProject: true })
})

it("uses the Refracto next to the command line when the project has none of its own", async () => {
  await enterProject()

  expect(await openProject()).toMatchObject({ PROJECT_API: FITTING, run: expect.any(Function) })
})

it("asks for an update when the project's Refracto is from before the command line had its own package", async () => {
  await enterProject({ ".": "./project.js" })

  await expect(openProject()).rejects.toMatchObject({
    code: "versionMismatch",
    message: expect.stringContaining("Update `@better-apps/refracto` in the project")
  })
})

it.each([
  ["the project's Refracto when it is older", FITTING - 1, "Update `@better-apps/refracto` in the project"],
  ["the command line when it is older", FITTING + 1, "Update `@better-apps/refracto-cli`"]
])("asks for an update of %s", async (_name, version, message) => {
  await enterProject({ "./project": "./project.js" }, version)

  await expect(openProject()).rejects.toMatchObject({
    code: "versionMismatch",
    message: expect.stringContaining(message)
  })
})
