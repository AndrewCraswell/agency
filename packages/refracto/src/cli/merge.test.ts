import path from "node:path"
import { expect, it, vi } from "vitest"
import { localFolder } from "../adapters/localFolder.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createRunProject, newStory } from "../fixtures/runProject.ts"
import { startPart } from "./partFiles.ts"

// Each command starts a new Node process, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 })

it("reports the parts as one run, and fails until every part is there", async () => {
  const project = await createRunProject()
  const dataDir = path.join(project.directory, ".refracto")
  const savePart = async (index: number, result = createResult()) => {
    const part = await startPart(dataDir, { index, count: 2 }, localFolder(path.join(dataDir, "images")))
    await part.save(createRun([result]), [createResult().key, newStory("card").key])
  }
  await savePart(1)
  const incomplete = await project.refracto("merge")

  expect(incomplete.code).toBe(2)
  expect(incomplete.output).toContain("missing: 2")
  expect(await project.loadLatestRun()).toBeNull()

  await savePart(2, newStory("card"))
  const complete = await project.refracto("merge")

  expect(complete.code).toBe(1)
  expect(complete.output).toContain("2 results: 1 unchanged, 1 new.")
  expect((await project.loadLatestRun())?.results.map(({ storyId }) => storyId)).toEqual(["button--primary", "card"])
})

it.each(["0/4", "5/4", "2", "1/0"])("refuses to capture part %s", async (part) => {
  const project = await createRunProject()
  const { code, output } = await project.refracto("run", "--part", part)

  expect(code).toBe(2)
  expect(output).toContain("such as 2/4")
})
