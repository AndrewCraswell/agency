import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import type { BriefFilter } from "@better-apps/refracto/review/briefStore"
import { briefRun } from "@better-apps/refracto/review/local/briefRun"
import { expect, it, vi } from "vite-plus/test"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { organizationRecords } from "./organizationRecords.ts"
import { runRows, type BriefedRun } from "./runRows.ts"

const idOf = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10)

/** A project with one run a day, the oldest first. */
async function openRows(changes: readonly Partial<RunRecord>[]) {
  const database = await memoryDatabase()
  const records = organizationRecords(database)
  await records.addOrganization({ id: "contoso", workosId: "org_1", name: "Contoso" })

  const projectId = (await records.addProject({
    organizationId: "contoso",
    name: "shop",
    host: "forge.example",
    repositoryId: "1",
    repository: "ada/shop",
    folder: "",
    isOpenToEveryone: true
  }))!

  const files = runsIn(memoryObjects())

  for (const [index, change] of changes.entries()) {
    await files.saveRun({ ...createRun([]), id: idOf(index + 1), ...change })
  }

  const readFile = vi.spyOn(files, "readFile")

  const briefWithoutPictures = async (run: RunRecord): Promise<BriefedRun> => ({
    brief: await briefRun(run, async () => null),
    missingPictures: []
  })

  const open = (brief = briefWithoutPictures, hasPicture = async (_hash: string) => false) =>
    runRows(database).open({ projectId, files, brief, hasPicture })

  const { find } = open()

  const findIds = async (limit: number, filter?: BriefFilter) => {
    const { briefs, next } = await find(limit, filter)

    return { ids: briefs.map(({ id }) => id), next }
  }

  return { files, readFile, find, findIds, open, records, projectId }
}

const many = (count: number, change: Partial<RunRecord> = {}) => Array.from({ length: count }, () => change)

it("reads each run once, and again after it changed", async () => {
  const { files, readFile, find } = await openRows(many(3))

  await find(3)
  await find(3)
  expect(readFile).toHaveBeenCalledTimes(3)

  await files.updateRun(idOf(2), async (run) => ({ ...run, title: "Another title" }))
  const { briefs } = await find(3)
  expect(readFile).toHaveBeenCalledTimes(4)
  expect(briefs[1]).toMatchObject({ id: idOf(2), title: "Another title" })
})

it("reads a changed run once when two lists ask at the same moment", async () => {
  const { readFile, find } = await openRows(many(2))
  await Promise.all([find(2), find(2)])

  expect(readFile).toHaveBeenCalledTimes(2)
})

it("notices a change to an older run of a branch", async () => {
  const { files, find } = await openRows([{ branch: "buttons" }, {}])
  await find(2)
  await files.updateRun(idOf(1), async (run) => ({ ...run, isClosed: true }))

  expect((await find(1, { branch: "buttons" })).briefs[0]?.isClosed).toBe(true)
})

it("only reads so many new runs in one step, and says where to go on", async () => {
  const { readFile, findIds } = await openRows(many(12))
  const first = await findIds(12)

  expect(readFile).toHaveBeenCalledTimes(10)
  expect(first.ids).toHaveLength(10)
  expect(first.next).toBe(idOf(3))
  expect(await findIds(12, { before: idOf(3) })).toEqual({ ids: [idOf(2), idOf(1)], next: null })
  expect((await findIds(12)).ids).toHaveLength(12)
})

it("goes from page to page", async () => {
  const { findIds } = await openRows(many(3))

  expect(await findIds(2)).toEqual({ ids: [idOf(3), idOf(2)], next: idOf(2) })
  expect(await findIds(2, { before: idOf(2) })).toEqual({ ids: [idOf(1)], next: null })
  expect(await findIds(2, { after: idOf(2) })).toEqual({ ids: [idOf(3)], next: null })
})

it("finds a few runs among many by commit and author, without skipping any", async () => {
  const kat = { name: "Kat Larsson", email: "kat@example.com" }

  const { findIds } = await openRows([
    ...many(3, { commit: "7c60fe0", author: kat }),
    ...many(6, { commit: "07c60fe", author: null })
  ])

  expect(await findIds(2, { author: "larsson" })).toEqual({ ids: [idOf(3), idOf(2)], next: idOf(2) })
  expect(await findIds(2, { author: "larsson", before: idOf(2) })).toEqual({ ids: [idOf(1)], next: null })
  expect((await findIds(5, { author: "KAT@example.com" })).ids).toHaveLength(3)
  expect((await findIds(5, { author: "example.com" })).ids).toEqual([])
  expect((await findIds(5, { commit: "7c60" })).ids).toHaveLength(3)
  expect((await findIds(5, { commit: "%" })).ids).toEqual([])
})

it("reads a run again when a picture that was missing arrives, and not before", async () => {
  const { readFile, open } = await openRows(many(2))
  const stored = new Set<string>()

  const { find } = open(
    async (run) => ({
      brief: await briefRun(run, async () => null),
      missingPictures: run.id === idOf(1) && !stored.has("late") ? ["late"] : []
    }),
    async (hash) => stored.has(hash)
  )

  await find(2)
  await find(2)
  expect(readFile).toHaveBeenCalledTimes(2)

  stored.add("late")
  await find(2)
  await find(2)
  expect(readFile.mock.calls.slice(2)).toEqual([[idOf(1)]])
})

it("needs both the branch and the pull request when a search has both", async () => {
  const pullRequest = { number: 7, url: "https://forge.example/7", title: "New buttons" }

  const { findIds } = await openRows([
    { branch: "buttons", pullRequest },
    { branch: "forms", pullRequest },
    { branch: "buttons" }
  ])

  expect(await findIds(5, { branch: "buttons", pullRequest: 7 })).toEqual({ ids: [idOf(1)], next: null })
  expect((await findIds(5, { pullRequest: 7 })).ids).toEqual([idOf(2), idOf(1)])
})

it("leaves out runs of named stories, and doesn’t read them again", async () => {
  const { readFile, findIds } = await openRows([{}, { onlyStories: ["Card"] }])
  await findIds(2)

  expect((await findIds(2)).ids).toEqual([idOf(1)])
  expect(readFile).toHaveBeenCalledTimes(2)
})

const failed = {
  status: "failed",
  reason: "render",
  message: "Broken",
  image: null,
  content: null
} as const

it("shows a run without its pictures when they would fill the row", async () => {
  const results = [createResult({ name: "x".repeat(700_000), outcome: failed })]
  const { files, find, open } = await openRows([{ results }])
  const answered = (await briefRun((await files.loadRun(idOf(1)))!, async () => null)).view
  const [brief] = (await find(1)).briefs

  expect(answered.preview).toHaveLength(1)
  expect(brief?.view).toEqual({ ...answered, preview: [] })

  await files.updateRun(idOf(1), async (run) => ({ ...run, title: "Another title" }))

  const { find: findShared } = open(async (run) => {
    const shared = await briefRun(run, async () => null)

    return {
      brief: { ...shared, ownViews: { others: shared.view, byPerson: { ada: shared.view } } },
      missingPictures: []
    }
  })

  const [shared] = (await findShared(1)).briefs
  const small = { ...answered, preview: [] }
  expect(shared?.ownViews).toEqual({ others: small, byPerson: { ada: small } })
})

it("keeps nothing of a project that is gone", async () => {
  const { find, open, records, projectId } = await openRows(many(2))
  await find(2)
  await records.deleteProject(projectId)

  expect(await open().find(2)).toEqual({ briefs: [], next: idOf(1) })
})
