import path from "node:path"
import { expect, it } from "vite-plus/test"
import { localFolder } from "../adapters/localFolder.ts"
import { runsIn } from "../adapters/objectStorage.ts"
import { collect } from "../collect.ts"
import type { StoryResult } from "../contracts/runRecord.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { hashBytes } from "../hash.ts"
import { sliceRun } from "../slicedRun.ts"
import { headOf, joinRun } from "../slicedRun.ts"
import { joinOnDisk } from "./joinedRun.ts"
import { openParts, startPart } from "./partFiles.ts"

const outcome = {
  status: "captured",
  visual: { status: "unchanged", image: hashBytes("card"), unstable: false },
  accessibility: { status: "off" },
  content: null
} as const

/** Stories with two modes each. */
const results = Array.from({ length: 700 }, (_value, index) => `card-${String(index).padStart(3, "0")}--open`).flatMap(
  (storyId) =>
    ["dark", "light"].map((mode) => createResult({ storyId, mode, key: `${storyId}/${mode}`, baseline: null, outcome }))
)

/** Saves parts as several machines do. */
async function savePart(dataDir: string, index: number, count: number, own: readonly StoryResult[], planned = results) {
  const part = await startPart(dataDir, { index, count }, localFolder(path.join(dataDir, "images")))

  await part.save(
    sliceRun(createRun(own)),
    planned.map(({ key }) => key),
    null
  )
}

it("joins parts in slices that never divide a story, as often as someone reads them", async () => {
  const dataDir = await createTemporaryFolder()
  await Promise.all(
    [1, 2, 3].map((index) =>
      savePart(
        dataDir,
        index,
        3,
        results.filter((_result, position) => position % 3 === index - 1)
      )
    )
  )

  const run = await joinOnDisk(dataDir, await openParts(dataDir), { id: "joined" })
  const slices = await collect(run.saved.read())
  const edges = slices.map((slice) => [slice.results[0]?.mode, slice.results.at(-1)?.mode])

  expect(slices.length).toBeGreaterThan(3)
  expect(new Set(edges.map(([first, last]) => `${first} to ${last}`))).toEqual(new Set(["dark to light"]))
  expect(headOf(run)).toMatchObject({ id: "joined", results: [] })
  expect(await joinRun(run)).toEqual({ ...createRun(results), id: "joined", workers: 3, passedRules: {} })

  const runs = runsIn(memoryObjects())
  await runs.saveRun(headOf(run), run.saved.read())

  expect((await runs.loadRun("joined"))?.results).toEqual(results)
})

it("saves nothing of a run when a machine left a story out", async () => {
  const dataDir = await createTemporaryFolder()
  await savePart(dataDir, 1, 1, results.slice(1))

  await expect(openParts(dataDir).then((parts) => joinOnDisk(dataDir, parts, {}))).rejects.toThrow(
    "some stories are missing"
  )
})

it("says how far it got when a result can't be used", async () => {
  const dataDir = await createTemporaryFolder()
  const wrong = results.map((result, index) => (index === 1300 ? { ...result, durationMs: Number.NaN } : result))
  await savePart(dataDir, 1, 1, wrong)

  await expect(openParts(dataDir).then((parts) => joinOnDisk(dataDir, parts, {}))).rejects.toThrow(
    /after the first 1,\d{3} in .*part\.json[^]*durationMs/
  )
})
