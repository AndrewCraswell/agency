import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { RECENT_RUNS } from "../engine/applyChecks.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { sliceRun } from "../slicedRun.ts"
import { addUnstableRun, readUnstableRuns } from "./unstableRuns.ts"

const { key } = createResult()

const unstable = createResult({
  outcome: {
    status: "captured",
    visual: { status: "unchanged", image: "old", unstable: true },
    accessibility: { status: "off" },
    content: null
  }
})

it("remembers the last runs of the whole project, the newest first", async () => {
  const folder = await createTemporaryFolder()
  expect(await readUnstableRuns(folder)).toEqual([])

  await addUnstableRun(folder, sliceRun({ ...createRun([unstable]), id: "1" }))
  await addUnstableRun(folder, sliceRun({ ...createRun([createResult()]), id: "2" }))
  await addUnstableRun(folder, sliceRun({ ...createRun([unstable]), id: "3", onlyStories: [key] }))

  expect(await readUnstableRuns(folder)).toEqual([
    { id: "2", keys: [] },
    { id: "1", keys: [key] }
  ])
})

it("forgets the oldest runs", async () => {
  const folder = await createTemporaryFolder()

  for (let id = 0; id <= RECENT_RUNS; id += 1) {
    // Each one reads what the last one wrote.
    await addUnstableRun(folder, sliceRun({ ...createRun([]), id: String(id) }))
  }

  const runs = await readUnstableRuns(folder)
  expect([runs.length, runs.at(-1)?.id]).toEqual([RECENT_RUNS, "1"])
})

it("starts again after a damaged file", async () => {
  const folder = await createTemporaryFolder()
  await mkdir(path.join(folder, "cache"))
  await writeFile(path.join(folder, "cache", "unstable.json"), "{")

  expect(await readUnstableRuns(folder)).toEqual([])
})
