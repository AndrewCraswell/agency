import { expect, it, vi } from "vite-plus/test"
import { imagesIn, runsIn } from "../../adapters/objectStorage.ts"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { createRunId } from "../../engine/runParts.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { memoryRecords } from "../../fixtures/memoryRecords.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { wholeSource } from "../../fixtures/wholeSource.ts"
import { changeSlices } from "../../slicedRun.ts"
import type { RunSearch } from "../source.ts"
import { createLocalSource, type LocalSourceOptions } from "./createLocalSource.ts"

const isNew = createResult({
  outcome: {
    status: "captured",
    visual: { status: "new", image: "a", previous: null },
    accessibility: { status: "checked", reused: false, strict: false, violations: [] },
    content: null
  }
})

const dayOf = (day: number) => String(day).padStart(2, "0")
const idOf = (day: number) => `2026-01-${dayOf(day)}`

/** Opens a project in the cloud with one run a day, the oldest first. */
async function openProject(runs: readonly Partial<RunRecord>[], options: Pick<LocalSourceOptions, "correctRuns"> = {}) {
  const objects = memoryObjects()
  const stored = runsIn(objects)

  for (const [index, changes] of runs.entries()) {
    const day = index + 1
    await stored.saveRun({
      ...createRun([]),
      id: idOf(day),
      startedAt: `${idOf(day)}T10:00:00.000Z`,
      ...changes
    })
  }

  const source = wholeSource(
    createLocalSource({
      project: "shop",
      projectDir: ".",
      configFile: null,
      blobs: imagesIn(objects),
      records: { ...memoryRecords(), ...stored },
      readCheckout: async () => ({ branch: "main", commit: "abc" }),
      me: null,
      findStorybook: async () => ({ state: "missing" }),
      ...options
    })
  )

  const find = async (search: Partial<RunSearch> = {}) => {
    const { runs: found, next } = await source.findRuns({ limit: 20, ...search })

    return { found: found.map(({ id, outcome }) => [id, outcome]), next }
  }

  return { source, stored, objects, find }
}

it("returns one page after the other, and says when there are no more", async () => {
  const { find } = await openProject([{}, {}, {}, {}])

  expect(await find({ limit: 2 })).toEqual({
    found: [
      [idOf(4), "unchanged"],
      [idOf(3), "unchanged"]
    ],
    next: idOf(3)
  })
  expect(await find({ limit: 2, before: idOf(3) })).toEqual({
    found: [
      [idOf(2), "unchanged"],
      [idOf(1), "unchanged"]
    ],
    next: null
  })
})

it("finds runs by pull request, branch, commit, and author", async () => {
  const pullRequest = { number: 142, url: "https://github.com/ada/shop/pull/142", title: "New buttons" }

  const { find, source } = await openProject([
    { branch: "buttons", commit: "7c60fe0aaa", pullRequest },
    { branch: "forms", commit: "1234567bbb", author: { name: "Kat Larsson", email: "kat@example.com" } },
    { branch: "forms", author: null }
  ])

  expect((await find({ pullRequest: 142 })).found).toEqual([[idOf(1), "unchanged"]])
  expect((await find({ branch: "forms" })).found).toHaveLength(2)
  expect((await find({ branch: "forms", commit: "1234567" })).found).toEqual([[idOf(2), "unchanged"]])
  expect((await find({ author: "larsson" })).found).toEqual([[idOf(2), "unchanged"]])
  expect((await find({ author: "Kat@example.com" })).found).toEqual([[idOf(2), "unchanged"]])
  expect((await find({ author: "example.com" })).found).toEqual([])
  expect((await source.findRuns({ limit: 1, pullRequest: 142 })).runs[0]?.pullRequest).toEqual(pullRequest)
})

it("knows which runs a newer one of their branch replaced, also when no list has that one", async () => {
  const { find } = await openProject([
    { branch: "buttons", results: [isNew] },
    { branch: "forms", results: [isNew] },
    { branch: "buttons", results: [isNew] }
  ])

  expect((await find({ states: ["review"] })).found).toEqual([
    [idOf(3), "review"],
    [idOf(2), "review"]
  ])
  expect((await find({ states: ["replaced", "unchanged"] })).found).toEqual([[idOf(1), "replaced"]])
  expect((await find({ before: idOf(2) })).found).toEqual([[idOf(1), "replaced"]])
})

it("reads only so many runs at once, and says where to go on", async () => {
  const { find, objects } = await openProject([
    { branch: "buttons", commit: "abcdef0" },
    ...Array.from({ length: 30 }, () => ({}))
  ])

  const read = vi.spyOn(objects, "read")
  const first = await find({ commit: "abcdef" })

  expect(first).toEqual({ found: [], next: idOf(2) })
  expect(read).toHaveBeenCalledTimes(30)
  expect(await find({ commit: "abcdef", before: idOf(2) })).toEqual({ found: [[idOf(1), "unchanged"]], next: null })
})

it("has the runs that still take pictures on the first page", async () => {
  const now = new Date()
  const [finished, capturing] = [createRunId(now), createRunId(new Date(now.getTime() + 1))]
  const { find, stored } = await openProject([{}, { id: finished }])

  const start = {
    ...createRun([]),
    startedAt: now.toISOString(),
    isUploadingStorybook: false,
    hasStopped: false
  }

  await stored.started.save({ ...start, id: finished })
  await stored.started.save({ ...start, id: capturing, branch: "buttons" })

  expect((await find({ limit: 1 })).found).toEqual([
    [capturing, "capturing"],
    [finished, "unchanged"]
  ])
  expect((await find({ states: ["capturing"] })).found).toEqual([[capturing, "capturing"]])
  expect((await find({ states: ["capturing"], branch: "main" })).found).toEqual([])
  expect((await find({ states: ["unchanged"] })).found).toHaveLength(2)
  expect((await find({ before: capturing })).found).toHaveLength(2)
})

it("hands out a run the way it was saved", async () => {
  const { source, stored } = await openProject([
    { branch: "buttons", results: [isNew] },
    { branch: "buttons", results: [isNew] }
  ])

  await stored.started.save({
    ...createRun([]),
    id: idOf(3),
    startedAt: new Date().toISOString(),
    isUploadingStorybook: false,
    hasStopped: false
  })

  expect(await source.loadSavedRun(idOf(1))).toEqual({
    run: await stored.loadRun(idOf(1)),
    mine: null,
    outcome: "replaced",
    replacedBy: idOf(2),
    reviewers: [expect.objectContaining({ state: "waiting" })]
  })
  expect(await source.loadSavedRun(idOf(3))).toEqual({
    run: null,
    mine: null,
    outcome: "capturing",
    replacedBy: null,
    reviewers: []
  })
  expect(await source.loadSavedRun("nowhere")).toBeNull()
  expect(await source.loadSavedRun("../runs/1")).toBeNull()
})

it("finds the run that replaced an older one behind many that only came from decisions about it", async () => {
  const { source, stored } = await openProject([
    { branch: "buttons", results: [isNew], decisionCommits: ["approval"] },
    { branch: "buttons", results: [isNew], commit: "push" },
    ...Array.from({ length: 12 }, () => ({ branch: "buttons", commit: "approval" }))
  ])

  expect(await source.loadSavedRun(idOf(1))).toMatchObject({ outcome: "replaced", replacedBy: idOf(2) })

  await stored.updateRun(idOf(2), async (sliced) => changeSlices(sliced, (run) => ({ ...run, commit: "approval" })))
  expect(await source.loadSavedRun(idOf(1))).toMatchObject({ outcome: "review", replacedBy: null })
})

it("says what became of a run after it was saved, and counts what it reads again", async () => {
  const late = Array.from({ length: 31 }, (_, index) => ({ branch: `branch-${index}`, results: [isNew] }))

  const project = await openProject(late, {
    async correctRuns(runs) {
      const waiting = runs.filter(({ outcome }) => outcome === "review")
      await Promise.all(
        waiting.map(({ id }) =>
          project.stored.updateRun(id, async (sliced) => changeSlices(sliced, (run) => ({ ...run, isClosed: true })))
        )
      )

      return waiting.length > 0
    }
  })

  expect(await project.find({ states: ["review"] })).toEqual({ found: [], next: idOf(12) })
  expect((await project.find({ states: ["closed"], limit: 2 })).found).toEqual([
    [idOf(31), "closed"],
    [idOf(30), "closed"]
  ])
})

it("calls a closed run replaced when its branch has a newer one", async () => {
  const { find } = await openProject([
    { branch: "buttons", results: [isNew], isClosed: true },
    { branch: "buttons", results: [isNew], isClosed: true }
  ])

  expect((await find()).found).toEqual([
    [idOf(2), "closed"],
    [idOf(1), "replaced"]
  ])
})
