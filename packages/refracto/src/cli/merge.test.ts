import path from "node:path"
import { expect, it, vi } from "vitest"
import { localFolder } from "../adapters/localFolder.ts"
import type { VisualResult } from "../contracts/runRecord.ts"
import { hashBytes } from "../engine/blobs.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createRunProject } from "../fixtures/runProject.ts"
import { startPart } from "./partFiles.ts"

// Each command starts a new Node process, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 })

const image = hashBytes("image")

const resultFor = (storyId: string, visual: VisualResult) =>
  createResult({
    key: `${storyId}/default`,
    storyId,
    baseline: null,
    outcome: { status: "captured", visual, accessibility: { status: "off" }, content: null }
  })

it("reports the parts as one run, and fails until every part is there", async () => {
  const button = resultFor("button", { status: "unchanged", image, unstable: false })
  const card = resultFor("card", { status: "new", image, previous: null })
  const project = await createRunProject()
  const dataDir = path.join(project.directory, ".refracto")
  const savePart = async (index: number, result: typeof button) => {
    const part = await startPart(dataDir, { index, count: 2 }, localFolder(path.join(dataDir, "images")))
    await part.save(createRun([result]), [button.key, card.key])
  }
  await savePart(1, button)
  const incomplete = await project.refracto("merge")

  expect(incomplete.code).toBe(2)
  expect(incomplete.output).toContain("missing: 2")
  expect(await project.loadLatestRun()).toBeNull()

  await savePart(2, card)
  const complete = await project.refracto("merge")

  expect(complete.code).toBe(1)
  expect(complete.output).toContain("2 results: 1 unchanged, 1 new.")
  expect((await project.loadLatestRun())?.results.map(({ storyId }) => storyId)).toEqual(["button", "card"])
})

it.each(["0/4", "5/4", "2", "1/0"])("refuses to capture part %s", async (part) => {
  const project = await createRunProject()
  const { code, output } = await project.refracto("run", "--part", part)

  expect(code).toBe(2)
  expect(output).toContain("such as 2/4")
})
