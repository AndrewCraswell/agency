import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import type { SlicedRun } from "@better-apps/refracto/contracts/slicedRun"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import type { BriefFilter } from "@better-apps/refracto/review/briefStore"
import { briefRun, toApprovedState } from "@better-apps/refracto/review/local/briefRun"
import { describeRunChanges } from "@better-apps/refracto/review/local/describeRunChanges"
import { changeSlices, headOf, naming } from "@better-apps/refracto/slicedRun"
import { sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { expect, it, vi } from "vite-plus/test"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { organizationRecords, type D1Database } from "./organizationRecords.ts"
import { runRows, type BriefedRun, type RunRowsOptions } from "./runRows.ts"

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

  const briefWithoutPictures = async (run: SlicedRun): Promise<BriefedRun> => ({
    brief: await briefRun(run, async () => null),
    changes: describeRunChanges(toApprovedState(run), async () => null),
    missingPictures: new Set()
  })

  const open = (brief = briefWithoutPictures, hasPicture = async (_hash: string) => false) =>
    runRows(database).open({ projectId, files, brief, hasPicture })

  const rows = open()

  const findIds = async (limit: number, filter?: BriefFilter) => {
    const { briefs, next } = await rows.find(limit, filter)

    return { ids: briefs.map(({ id }) => id), next }
  }

  return { ...rows, database, files, readFile, findIds, open, records, projectId }
}

const many = (count: number, change: Partial<RunRecord> = {}) => Array.from({ length: count }, () => change)

it("reads each run once, and again after it changed", async () => {
  const { files, readFile, find } = await openRows(many(3))

  await find(3)
  await find(3)
  expect(readFile).toHaveBeenCalledTimes(3)

  await files.updateRun(idOf(2), async (sliced) => changeSlices(sliced, (run) => ({ ...run, title: "Another title" })))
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
  await files.updateRun(idOf(1), async (sliced) => changeSlices(sliced, (run) => ({ ...run, isClosed: true })))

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

it("counts the open issues at several moments with one question to the database", async () => {
  const issue = {
    rule: "label",
    impact: "serious",
    help: "",
    helpUrl: "",
    tags: [],
    elements: [],
    isNew: true
  } as const

  const withIssues = (count: number): Partial<RunRecord> => ({
    results: Array.from({ length: count }, (_, index) =>
      createResult({
        key: `card--${index}/default`,
        storyId: `card--${index}`,
        outcome: {
          status: "captured",
          visual: { status: "unchanged", image: "a", unstable: false },
          accessibility: { status: "checked", reused: false, strict: false, violations: [{ ...issue, elements: [] }] },
          content: null
        }
      })
    )
  })

  const { countOpenIssues, database, find } = await openRows([
    { ...withIssues(1), startedAt: "2026-01-01T00:00:00Z" },
    { ...withIssues(4), startedAt: "2026-01-02T00:00:00Z", branch: "buttons" },
    { ...withIssues(2), startedAt: "2026-01-03T00:00:00Z", branch: "master" },
    // It took so long that a run of the other branch started after it, and still has an older ID.
    { ...withIssues(5), startedAt: "2026-01-02T12:00:00Z" },
    { ...withIssues(3), startedAt: "2026-01-05T00:00:00Z" }
  ])

  const moments = [idOf(1), idOf(3), idOf(4), idOf(5), idOf(9)]
  const asked = vi.spyOn(database, "prepare")

  expect(await countOpenIssues(["main", "master"], moments)).toEqual([null, 1, 2, 2, 3])

  // Everything has a row now.
  asked.mockClear()
  await countOpenIssues(["main", "master"], moments)
  expect(asked).toHaveBeenCalledTimes(1)
  expect((await find(1)).briefs[0]?.openIssueCount).toBe(3)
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

it("reads a run again after a list when a picture that was missing has arrived, and not before", async () => {
  const { readFile, open } = await openRows(many(2))
  const stored = new Set<string>()

  const { find, catchUp } = open(
    async (run) => ({
      brief: await briefRun(run, async () => null),
      changes: [],
      missingPictures: new Set(headOf(run).id === idOf(1) && !stored.has("late") ? ["late"] : [])
    }),
    async (hash) => stored.has(hash)
  )

  await find(2)
  await catchUp()
  await find(2)
  await catchUp()
  expect(readFile).toHaveBeenCalledTimes(2)

  stored.add("late")
  await find(2)
  expect(readFile).toHaveBeenCalledTimes(2)

  await catchUp()
  await find(2)
  await catchUp()
  expect(readFile.mock.calls.slice(2)).toEqual([[idOf(1)]])
})

/** Makes the rows look as if another version of Refracto had made them. */
const changeFormat = (database: D1Database, format: number) =>
  drizzle(database).run(sql`update runs set version = ${format} || substr(version, instr(version, ' '))`)

it("shows rows of another format at once, and makes a few of them again afterwards", async () => {
  const { database, readFile, find, catchUp } = await openRows(many(12))
  await find(10)
  await find(2, { before: idOf(3) })
  await changeFormat(database, 99)
  readFile.mockClear()

  expect((await find(12)).briefs).toHaveLength(12)
  expect(readFile).not.toHaveBeenCalled()

  await catchUp()
  expect(readFile).toHaveBeenCalledTimes(10)

  await find(12)
  await catchUp()
  await find(12)
  await catchUp()
  expect(readFile).toHaveBeenCalledTimes(12)
})

it("doesn’t show rows that lack something, or that are older than their file", async () => {
  const { database, files, readFile, find } = await openRows(many(2))
  await find(2)
  await changeFormat(database, 1)
  await find(2)
  expect(readFile).toHaveBeenCalledTimes(4)

  await changeFormat(database, 99)
  await files.updateRun(idOf(1), async (sliced) => changeSlices(sliced, (run) => ({ ...run, title: "Another title" })))
  expect((await find(2)).briefs[1]?.title).toBe("Another title")
  expect(readFile).toHaveBeenCalledTimes(5)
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
  const answered = (await briefRun((await files.openRun(idOf(1)))!, async () => null)).view
  const [brief] = (await find(1)).briefs

  expect(answered.preview).toHaveLength(1)
  expect(brief?.view).toEqual({ ...answered, preview: [] })

  await files.updateRun(idOf(1), async (sliced) => changeSlices(sliced, (run) => ({ ...run, title: "Another title" })))

  const { find: findShared } = open(async (run) => {
    const shared = await briefRun(run, async () => null)

    return {
      brief: { ...shared, ownViews: { others: shared.view, byPerson: { ada: shared.view } } },
      changes: [],
      missingPictures: new Set()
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

const newStory = (storyId: string, change: Partial<StoryResult> = {}) =>
  createResult({
    key: `${storyId}/default`,
    storyId,
    name: storyId,
    baseline: null,
    outcome: {
      status: "captured",
      visual: { status: "new", image: storyId, previous: null },
      accessibility: { status: "off" },
      content: null
    },
    ...change
  })

const accepted = { image: "accepted", violations: null } as const
const review = { reviewer: { name: "Kat", email: "kat@example.com" }, submittedAt: "2026-02-01", note: "" }

it("forgets what a run changed once someone changes the run", async () => {
  const { files, find, listWaiting, listWaitingStories, findChangeDates } = await openRows([
    { results: [newStory("card--one"), newStory("card--two", { decisions: accepted }), newStory("tabs--one")] }
  ])

  await find(1)
  expect(await listWaiting([idOf(1)])).toEqual([
    { runId: idOf(1), componentId: "card", changeId: "card--one" },
    { runId: idOf(1), componentId: "tabs", changeId: "tabs--one" }
  ])
  expect((await listWaitingStories([idOf(1)])).map(({ id }) => id)).toEqual(["card--one", "tabs--one"])

  await files.updateRun(idOf(1), async (sliced) =>
    changeSlices(naming(sliced, ["card--one"]), (run) => ({
      ...run,
      review,
      results: run.results.map((result) =>
        result.storyId === "card--one" ? { ...result, decisions: accepted } : result
      )
    }))
  )
  await find(1)

  expect(await listWaiting([idOf(1)])).toEqual([])
  expect(await findChangeDates(["card", "tabs"])).toEqual(new Map([["card", "2026-02-01"]]))
})

it("finds the newest approved changes of a component among many runs", async () => {
  const { database, find, renew, findChangeDates, listApproved } = await openRows([
    ...many(12, { results: [newStory("card--one", { decisions: accepted })], review }),
    { results: [newStory("card--one")] },
    { onlyStories: ["card"], results: [newStory("card--one", { decisions: accepted })] }
  ])

  await find(10, { before: idOf(13) })
  await renew(idOf(1))
  await renew(idOf(14))
  const approved = await listApproved("card", 20)

  expect(approved.map(({ run }) => run.id)).toEqual([
    ...Array.from({ length: 10 }, (_, day) => idOf(12 - day)),
    idOf(1)
  ])
  expect(approved[0]).toMatchObject({ at: "2026-02-01", shot: { storyId: "card--one" } })
  expect(await listApproved("card", 2)).toHaveLength(2)
  expect(await listApproved("car", 2)).toEqual([])
  expect(await findChangeDates(["card", "gone"])).toEqual(new Map([["card", "2026-02-01"]]))

  // Their files count no longer, and no list asks for them. The numbers must not compare as texts.
  await changeFormat(database, 2)
  expect(await listApproved("card", 20)).toEqual([])
  expect(await findChangeDates(["card"])).toEqual(new Map())
  await changeFormat(database, 10)
  expect(await listApproved("card", 20)).toHaveLength(11)
})

it("keeps the changes of a run with thousands of stories in one component, or in as many", async () => {
  const name = "x".repeat(300)

  const { find, listWaiting, listWaitingStories } = await openRows([
    { results: Array.from({ length: 2500 }, (_, index) => newStory(`card--${index}`, { name })) },
    { results: Array.from({ length: 2500 }, (_, index) => newStory(`card${index}--one`, { name })) }
  ])

  await find(2)

  expect(await listWaitingStories([idOf(1)])).toHaveLength(1000)
  expect(await listWaiting([idOf(2)])).toHaveLength(2500)
  expect(await listWaitingStories([idOf(2)])).toHaveLength(2500)
})

it("reads one run at a time, also when several lists need different ones", async () => {
  let reading = 0
  let mostAtOnce = 0

  const { open } = await openRows(many(6))

  const { find } = open(async (run) => {
    reading += 1
    mostAtOnce = Math.max(mostAtOnce, reading)
    await new Promise((resolve) => setTimeout(resolve, 1))
    reading -= 1

    return { brief: await briefRun(run, async () => null), changes: [], missingPictures: new Set() }
  })

  const pages = await Promise.all([undefined, idOf(5), idOf(3)].map((before) => find(1, { before })))

  expect(pages.flatMap(({ briefs }) => briefs.map(({ id }) => id))).toEqual([idOf(6), idOf(4), idOf(2)])
  expect(mostAtOnce).toBe(1)
})

it("saves a run again when it changed while its row was made", async () => {
  const { files, open } = await openRows([{ title: "Before" }])
  const isRead = Promise.withResolvers<void>()
  const canGoOn = Promise.withResolvers<void>()

  const { find, renew } = open(async (run) => {
    isRead.resolve()
    await canGoOn.promise

    return { brief: await briefRun(run, async () => null), changes: [], missingPictures: new Set() }
  })

  const list = find(1)
  await isRead.promise
  await files.updateRun(idOf(1), async (sliced) => changeSlices(sliced, (run) => ({ ...run, title: "After" })))
  const renewed = renew(idOf(1))
  canGoOn.resolve()
  await Promise.all([list, renewed])

  const { find: findSaved } = open(async () => {
    throw new Error("The row is old.")
  })

  expect((await findSaved(1)).briefs[0]?.title).toBe("After")
})

it("finds a picture that arrives behind many that stay missing", async () => {
  const { open } = await openRows(many(1))
  const missingPictures = Array.from({ length: 200 }, (_, index) => `picture-${index}`)
  let hasArrived = false

  const makeRow = vi.fn<RunRowsOptions["brief"]>(async (run) => ({
    brief: await briefRun(run, async () => null),
    changes: [],
    missingPictures: new Set(hasArrived ? [] : missingPictures)
  }))

  const hasPicture = vi.fn<RunRowsOptions["hasPicture"]>(async (hash) => hasArrived && hash === "picture-170")
  const random = vi.spyOn(Math, "random").mockReturnValue(0)
  const { find, catchUp } = open(makeRow, hasPicture)
  await find(1)
  hasArrived = true
  await catchUp()
  expect(makeRow).toHaveBeenCalledTimes(1)

  random.mockReturnValue(0.8)
  hasPicture.mockClear()
  await find(1)
  await catchUp()
  random.mockRestore()

  expect(hasPicture).toHaveBeenCalledTimes(50)
  expect(makeRow).toHaveBeenCalledTimes(2)
})
