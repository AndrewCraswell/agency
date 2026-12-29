import { imagesIn } from "@better-apps/refracto/adapters/objectStorage"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { writeBlob } from "@better-apps/refracto/engine/blobs"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { hashBytes } from "@better-apps/refracto/hash"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import { expect, it } from "vite-plus/test"
import { prepareProject } from "./fixtures/dashboard.ts"
import { readOtherRun } from "./otherRun.ts"
import { listRuns, type RunsFlags } from "./runs.ts"
import { reportOtherRun } from "./status.ts"

const picture = Buffer.from("a new picture")
const now = () => new Date("2026-03-02T12:00:00Z")

const added = createResult({
  key: "button--primary/default",
  storyId: "button--primary",
  baseline: null,
  outcome: {
    status: "captured",
    visual: { status: "new", image: hashBytes(picture), previous: null },
    accessibility: { status: "off" },
    content: null
  }
})

const run = (hour: number, changes: Partial<RunRecord>): RunRecord => ({
  ...createRun([]),
  id: `2026-03-02T${String(hour).padStart(2, "0")}-00-00-5123-1Z`,
  startedAt: `2026-03-02T${String(hour).padStart(2, "0")}:00:00Z`,
  ...changes
})

const linkTo = (number: number, title: string) => ({
  number,
  title,
  url: `https://github.com/contoso/shop/pull/${number}`
})

/** Opens a dashboard with the server's own code behind it, so that both sides have to agree. */
async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const records = memoryRecords()
  const blobs = imagesIn(memoryObjects())
  await writeBlob(blobs, picture)

  for (const saved of [
    run(5, { branch: "links", title: "Links", pullRequest: linkTo(135, "Links") }),
    run(6, { branch: "buttons", title: "First try", pullRequest: linkTo(142, "First try"), results: [added] }),
    run(7, { branch: "icons", title: "Larger icons", pullRequest: linkTo(141, "Larger icons") }),
    run(8, { branch: "buttons", title: "New buttons", pullRequest: linkTo(142, "New buttons"), results: [added] })
  ]) {
    await records.saveRun(saved)
  }

  dashboard.source = createLocalSource({
    project: "shop",
    projectDir: ".",
    configFile: null,
    blobs,
    records,
    readCheckout: async () => ({ branch: "main", commit: "abc" }),
    me: null,
    findStorybook: async () => ({ state: "missing" })
  })

  const readRuns = async (flags: RunsFlags = {}) => {
    clearOutput()
    await listRuns(flags, { keys, now })

    return readOutput()
  }

  const readStatus = async (name: string) => {
    clearOutput()

    return { code: await readOtherRun({ run: name }, (other) => reportOtherRun(other, {}), keys), text: readOutput() }
  }

  return { readRuns, readStatus }
}

it("lists the runs that the server has, with every filter", async () => {
  const { readRuns } = await prepare()

  const titles = async (flags: RunsFlags) =>
    JSON.parse(await readRuns({ ...flags, json: true })).runs.map(({ title }: { title: string }) => title)

  expect(await titles({})).toEqual(["New buttons", "Larger icons", "Links"])
  expect(await titles({ state: "replaced" })).toEqual(["First try"])
  expect(await titles({ branch: "links" })).toEqual(["Links"])
  expect(await titles({ author: "kowal" })).toHaveLength(3)
  expect(await titles({ author: "someone else" })).toEqual([])
  expect(await titles({ before: "141" })).toEqual(["Links"])
})

it("goes on with the older runs where the first list ends", async () => {
  const { readRuns } = await prepare()
  const first = await readRuns({ limit: 2 })

  expect(first).toContain("Larger icons")
  expect(first).toContain("refracto runs --limit 2 --before 141")
  expect(await readRuns({ limit: 2, before: "141" })).toContain("Links")
})

it("says how the run of a pull request stands", async () => {
  const { readStatus } = await prepare()
  const newest = await readStatus("142")

  expect(newest.code).toBe(1)
  expect(newest.text).toContain("1 new")
  expect((await readStatus("buttons")).text).toContain("1 new")
  expect((await readStatus("2026-03-02T06-00-00-5123-1Z")).text).toContain(
    "A newer run of this branch replaced this one."
  )
  expect((await readStatus("141")).code).toBe(0)
  await expect(readStatus("9")).rejects.toMatchObject({ code: "noRun" })
  await expect(readStatus("2020-03-02T06-00-00-5123-1Z")).rejects.toMatchObject({ code: "noRun" })
})
