import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { expect, it, onTestFinished } from "vite-plus/test"
import { checkVersion, openProject } from "./openProject.ts"

/** Goes to a new project. With `exports`, it has its own Refracto. */
async function enterProject(exports?: Record<string, string>) {
  const startFolder = process.cwd()
  const directory = await createTemporaryFolder()

  if (exports) {
    const refracto = path.join(directory, "node_modules", "@better-apps", "refracto")
    await mkdir(refracto, { recursive: true })
    await writeFile(path.join(refracto, "package.json"), JSON.stringify({ type: "module", exports }))
    await writeFile(
      path.join(refracto, "project.js"),
      "export const PROJECT_API = 1\nexport const isFromProject = true\n"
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

  expect(await openProject()).toMatchObject({ PROJECT_API: 1, run: expect.any(Function) })
})

it("asks for an update when the project's Refracto is from before the command line had its own package", async () => {
  await enterProject({ ".": "./project.js" })

  await expect(openProject()).rejects.toMatchObject({
    code: "versionMismatch",
    message: expect.stringContaining("Update `@better-apps/refracto` in the project")
  })
})

it("asks for a newer command line when the project's Refracto is ahead of it", () => {
  expect(() => checkVersion(2)).toThrow("Update `@better-apps/refracto-cli`")
})
