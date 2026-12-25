import { expect, it } from "vite-plus/test"
import { imagesIn, runsIn } from "../../adapters/objectStorage.ts"
import type { StartedRun } from "../../contracts/startedRun.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { memoryRecords } from "../../fixtures/memoryRecords.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import type { RunStorybook } from "../model.ts"
import { createLocalSource } from "./createLocalSource.ts"

const HOUR_MS = 60 * 60_000

const capturing = (changes: Partial<StartedRun> = {}): StartedRun => ({
  id: "2026-01-02",
  project: "shop",
  branch: "buttons",
  commit: "abc",
  title: "Bigger buttons",
  author: { name: "Ada", email: "ada@example.com" },
  startedAt: new Date().toISOString(),
  isUploadingStorybook: true,
  hasStopped: false,
  ...changes
})

/** Opens a project whose runs are captured on other machines. */
function openProject(storybook: RunStorybook = { state: "missing" }) {
  const objects = memoryObjects()
  const runs = runsIn(objects, "shop")

  const source = createLocalSource({
    project: "shop",
    projectDir: ".",
    configFile: null,
    blobs: imagesIn(objects),
    records: { ...memoryRecords(), ...runs },
    readCheckout: async () => ({ branch: "main", commit: "abc" }),
    me: { name: "Kat Larsson", email: "kat@example.com" },
    findStorybook: async () => storybook
  })

  return { runs, source }
}

it("shows a run while its pictures are taken, until it has results", async () => {
  const { runs, source } = openProject()
  await runs.saveRun({ ...createRun([createResult()]), id: "2026-01-01" })
  await runs.started.save(capturing())

  expect((await source.listRuns()).map(({ id, outcome }) => [id, outcome])).toEqual([
    ["2026-01-02", "capturing"],
    ["2026-01-01", "unchanged"]
  ])
  expect(await source.loadRun("2026-01-02")).toMatchObject({
    title: "Bigger buttons",
    author: { name: "Ada" },
    outcome: "capturing",
    storybook: { state: "uploading" }
  })
  expect(await source.loadRun("../started/2026-01-02")).toBeNull()

  await runs.saveRun({ ...createRun([createResult()]), id: "2026-01-02" })

  expect((await source.listRuns()).map(({ id }) => id)).toEqual(["2026-01-02", "2026-01-01"])
  // The review doesn't wait for a Storybook that is still on its way.
  expect(await source.loadRun("2026-01-02")).toMatchObject({
    outcome: "unchanged",
    storybook: { state: "uploading" }
  })
})

it("opens the Storybook as soon as it is there", async () => {
  const storybook = { state: "ready", url: "/storybooks/2026-01-02" } as const
  const { runs, source } = openProject(storybook)
  await runs.started.save(capturing())

  expect(await source.loadRun("2026-01-02")).toMatchObject({ outcome: "capturing", storybook })
})

it.each([
  { reason: "it stopped", changes: { hasStopped: true, isUploadingStorybook: false } },
  { reason: "its machine broke down", changes: { startedAt: new Date(Date.now() - 3 * HOUR_MS).toISOString() } }
])("lists no run that ended without results because $reason, and says so on its page", async ({ changes }) => {
  const { runs, source } = openProject()
  await runs.started.save(capturing(changes))

  expect(await source.listRuns()).toEqual([])
  expect(await source.loadRun("2026-01-02")).toMatchObject({ outcome: "failed", storybook: { state: "missing" } })
})
