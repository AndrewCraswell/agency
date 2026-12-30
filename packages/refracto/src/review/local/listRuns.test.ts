import { expect, it, vi } from "vite-plus/test"
import { imagesIn, runsIn } from "../../adapters/objectStorage.ts"
import { createRunId } from "../../engine/runParts.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { memoryRecords } from "../../fixtures/memoryRecords.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { changeSlices } from "../../slicedRun.ts"
import type { ReviewerStore } from "../reviewerStore.ts"
import { createLocalSource, type LocalSourceOptions } from "./createLocalSource.ts"

const result = createResult()

const isNew = createResult({
  outcome: {
    status: "captured",
    visual: { status: "new", image: "new", previous: null },
    accessibility: { status: "off" },
    content: null
  },
  baseline: null
})

/** Two runs of one branch wait, and one has nothing to look at. */
async function openProject(options: Pick<LocalSourceOptions, "correctRuns" | "reviewers">) {
  const objects = memoryObjects()
  const runs = runsIn(objects)
  const day = (date: number) => ({ id: `2026-01-0${date}`, startedAt: `2026-01-0${date}T00:00:00.000Z` })
  await runs.saveRun({ ...createRun([isNew]), ...day(1), branch: "buttons" })
  await runs.saveRun({ ...createRun([isNew]), ...day(2), branch: "buttons" })
  await runs.saveRun({ ...createRun([result]), ...day(3), branch: "cards" })

  const source = createLocalSource({
    project: "shop",
    projectDir: ".",
    configFile: null,
    blobs: imagesIn(objects),
    records: { ...memoryRecords(), ...runs },
    readCheckout: async () => ({ branch: "main", commit: "abc" }),
    me: { name: "Kat Larsson", email: "kat@example.com" },
    findStorybook: async () => ({ state: "missing" }),
    ...options
  })

  return { source, runs, objects }
}

const never = async () => {
  throw new Error("A list doesn’t change who reviews a run.")
}

it("asks who reviews the runs and which of them ended at the same time", async () => {
  const isAsked = Promise.withResolvers<void>()

  const list = vi.fn<ReviewerStore["list"]>(async (runs) => {
    isAsked.resolve()

    return new Map(runs.map(({ id }) => [id, [{ personId: "ada", name: "Ada", isOptional: false, askedBy: null }]]))
  })

  const correctRuns = vi.fn<NonNullable<LocalSourceOptions["correctRuns"]>>(async () => {
    await isAsked.promise

    return false
  })

  const { source } = await openProject({
    correctRuns,
    reviewers: { myId: "kat", list, check: never, save: never, remove: never, checkApprover: never }
  })

  const [, newest] = await source.listRuns()

  expect(newest?.reviewers).toMatchObject([{ person: { name: "Ada" } }])
  expect(correctRuns.mock.calls[0]![0].map(({ id, outcome }) => [id, outcome])).toEqual([
    ["2026-01-03", "unchanged"],
    ["2026-01-02", "review"],
    ["2026-01-01", "replaced"]
  ])
})

it("reads the runs again when one of them has ended", async () => {
  const { source, runs } = await openProject({
    async correctRuns() {
      await runs.updateRun("2026-01-02", async (sliced) => changeSlices(sliced, (run) => ({ ...run, isClosed: true })))

      return true
    }
  })

  expect((await source.listRuns()).map(({ outcome }) => outcome)).toEqual(["unchanged", "closed", "replaced"])
})

it("only reads the started runs that can still take pictures", async () => {
  const { source, runs, objects } = await openProject({})

  const start = async (startedAt: Date) => {
    const id = createRunId(startedAt)
    const run = { ...createRun([]), id, startedAt: startedAt.toISOString() }
    await runs.started.save({ ...run, isUploadingStorybook: false, hasStopped: false })

    return id
  }

  await start(new Date("2026-01-04"))
  const id = await start(new Date())
  const read = vi.spyOn(objects, "read")

  expect((await source.listRuns())[0]).toMatchObject({ id, outcome: "capturing" })
  expect(read.mock.calls.filter(([key]) => key.startsWith("started-runs/"))).toHaveLength(1)
})
