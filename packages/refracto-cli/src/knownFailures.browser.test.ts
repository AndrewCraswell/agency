import { rm } from "node:fs/promises"
import path from "node:path"
import { createFakeStorybook } from "@better-apps/refracto/fixtures/fakeStorybook"
import { initTestRepository } from "@better-apps/refracto/fixtures/gitRepository"
import { runCommand } from "@better-apps/refracto/project/processes"
import { expect, it } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

const heading = `root.innerHTML = "<h1>Card</h1>"`

/** A play function that fails, with an error that names a generated class. */
const hidden = (className: string, element = "output") =>
  `emit("playFunctionThrewException", new Error('Received element is not visible:\\n  <${element}\\n  class="${className}"\\n/>'))`

it("blocks a branch only for failures that aren't on main yet", { timeout: 240_000 }, async () => {
  const project = await createRunProject()
  const git = (...args: string[]) => runCommand("git", args, project.directory)

  const capture = async (stories: Record<string, string>) =>
    project.refracto("run", "--build-dir", await createFakeStorybook(stories))

  initTestRepository(project.directory)

  const onMain = await capture({ card: heading, broken: hidden("_16o2x99d") })

  expect(onMain.output).toContain("2 results: 1 new, 1 failed.")
  expect(onMain.output).toContain("refracto failures record --all")
  expect(onMain.code).toBe(1)

  await project.refracto("approve", "--all")
  await project.refracto("failures", "record", "--all")
  await git("switch", "--create", "cards")
  // CI starts from a fresh clone, so it has only the committed baselines.
  await Promise.all(
    ["runs", "images"].map((folder) => rm(path.join(project.directory, ".refracto", folder), { recursive: true }))
  )

  const onBranch = await capture({ card: heading, broken: hidden("_1ab3k7f2") })

  expect(onBranch.output).toContain("2 results: 1 unchanged, 1 already failing on main.")
  expect(onBranch.code).toBe(0)

  const withNewFailures = await capture({ card: hidden("_16o2x99d"), broken: hidden("_16o2x99d", "dialog") })

  expect(withNewFailures.output).toContain("2 results: 2 failed.")
  expect(withNewFailures.output).not.toContain("--failures")
  expect(withNewFailures.code).toBe(1)
})
