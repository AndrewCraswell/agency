import { readdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { createFakeStorybook } from "@better-apps/refracto/fixtures/fakeStorybook"
import { LOCAL_FARM_KEY, startLocalFarm } from "@better-apps/refracto/fixtures/localFarm"
import { expect, it } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

it("never requests a machine for a failed build or an invalid prebuilt Storybook", async () => {
  const project = await createRunProject()
  await writeFile(
    path.join(project.directory, "refracto.config.ts"),
    `import { writeFileSync } from "node:fs"
export default {
  buildScript: "missing",
  farm: {
    name: "test",
    open() {
      writeFileSync("opened", "")
      throw new Error("Unexpected farm request")
    }
  }
}`
  )

  const failed = await project.refracto("run")
  expect(failed.code).toBe(2)
  expect(failed.output).toContain("package.json has no script with that name")
  expect((await project.refracto("run", "--build-dir", project.directory)).code).toBe(2)
  expect(await readdir(project.directory)).not.toContain("opened")
})

it("captures the only part of a run, as the workflow on GitHub asks for it", { timeout: 120_000 }, async () => {
  const farm = await startLocalFarm()
  const project = await createRunProject()
  await writeFile(
    path.join(project.directory, "refracto.config.ts"),
    `import { farmAt } from ${JSON.stringify(new URL("../../refracto/src/farm/farmAt.ts", import.meta.url).href)}
export default { farm: farmAt({ address: "${farm.name}", key: "${LOCAL_FARM_KEY}" }) }
`
  )

  const build = await createFakeStorybook({
    button: `root.innerHTML = "<h1>Button</h1>"`,
    card: `root.innerHTML = "<h1>Card</h1>"`
  })

  expect((await project.refracto("ci", "parts", "--build-dir", build)).output).toContain('["1/1"]')
  expect((await project.refracto("run", "--build-dir", build, "--part", "1/1")).code).toBe(0)
  expect((await project.refracto("ci", "merge")).output).toContain("2 results: 2 new.")

  const half = await project.refracto("run", "--build-dir", build, "--part", "1/2")

  expect(half.code).toBe(2)
  expect(half.output).toContain("so a run has only one part")
})
