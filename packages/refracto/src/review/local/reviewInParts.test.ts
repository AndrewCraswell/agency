import { PNG } from "pngjs"
import { expect, it } from "vite-plus/test"
import { imagesIn, runsIn } from "../../adapters/objectStorage.ts"
import type { PageSizes } from "../../adapters/savedRun.ts"
import type { RunRecord, StoryResult, Violation } from "../../contracts/runRecord.ts"
import type { StartedRun } from "../../contracts/startedRun.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { memoryRecords } from "../../fixtures/memoryRecords.ts"
import { contrast, createResult, createRun } from "../../fixtures/results.ts"
import type { Conversation, ReadyApproval, ReviewSubmission } from "../model.ts"
import { createLocalSource, type LocalSourceOptions } from "./createLocalSource.ts"

function createStory(id: string, overrides: Partial<StoryResult> = {}): StoryResult {
  const [component = "", name = ""] = id.split("--")

  return createResult({ key: `${id}/default`, storyId: id, title: component, name, ...overrides })
}

function createChange(
  id: string,
  overrides: Partial<StoryResult> = {},
  { image = `new-${id}`, newViolations = [] }: { image?: string; newViolations?: readonly Violation[] } = {}
): StoryResult {
  const violations = newViolations.map((violation) => ({ ...violation, isNew: true }))

  return createStory(id, {
    baseline: null,
    outcome: {
      status: "captured",
      content: null,
      visual: { status: "new", image, previous: null },
      accessibility: { status: "checked", reused: false, strict: false, violations }
    },
    ...overrides
  })
}

const OLD = "a".repeat(64)

/** A picture that isn't the approved one anymore. */
const createEdit = (id: string, baseline: string, overrides: Partial<StoryResult> = {}): StoryResult =>
  createStory(id, {
    baseline: { image: baseline, violations: {} },
    outcome: {
      status: "captured",
      content: null,
      visual: {
        status: "changed",
        image: `new-${id}`,
        baseline,
        comparison: {
          status: "different",
          differentPixels: 1,
          totalPixels: 9,
          sizeChanged: false,
          areas: [],
          diffImage: ""
        },
        unstable: false
      },
      accessibility: { status: "checked", reused: false, strict: false, violations: [] }
    },
    ...overrides
  })

const failure = createStory("dialog--open", {
  outcome: { status: "failed", reason: "play", message: "The dialog didn’t open.", image: null, content: null }
})

const onBranch = (...results: readonly StoryResult[]): RunRecord => ({ ...createRun(results), branch: "cards" })

async function openRun(run: RunRecord | null, options: Partial<LocalSourceOptions> = {}, sizes?: PageSizes) {
  const store = runsIn(memoryObjects(), sizes)
  const records = { ...memoryRecords(), ...store }

  if (run) {
    await records.saveRun(run)
  }

  const source = createLocalSource({
    project: "shop",
    projectDir: "",
    configFile: null,
    blobs: imagesIn(memoryObjects()),
    records,
    readCheckout: async ({ branch, commit }) => ({ branch, commit }),
    me: { name: "Kat Larsson", email: "kat@example.com" },
    findStorybook: async () => ({ state: "missing" }),
    ...options
  })

  const readApproved = async () =>
    Object.keys((await records.loadBaselines({ ...onBranch(), project: "shop" }))?.entries ?? {}).toSorted()

  return {
    records,
    source,
    readApproved,
    readSeen: async () => (await source.loadRunOverview("run-1"))?.seen ?? "",
    approve: (approvesReady: ReadyApproval, others: Partial<ReviewSubmission> = {}) =>
      source.submitReview("run-1", { verdicts: {}, acceptedIssues: {}, note: "", approvesReady, ...others })
  }
}

const everything = { text: "", from: 0, count: 10 }

const listIds = (rows: readonly { id: string }[] | undefined) => rows?.map(({ id }) => id)

it("counts what there is to review without listing it", async () => {
  const known = createStory("icon--small")
  const { source } = await openRun(onBranch(createChange("card--new"), createChange("menu--open"), failure, known))

  const overview = await source.loadRunOverview("run-1")

  expect(overview).toMatchObject({
    outcome: "review",
    counts: { changed: 3, open: 3 },
    storyCount: 3,
    groups: { attention: 1, change: 2, flaky: 0, known: 0, done: 0 },
    readyCount: 2,
    heldByIssuesCount: 0,
    firstComponentCount: null
  })
  expect(overview).not.toHaveProperty("changes")
})

it("lists the stories in the order of a review, one part after the other", async () => {
  const { source } = await openRun(onBranch(createChange("card--new"), failure, createChange("menu--open")))

  expect(listIds((await source.listRunStories("run-1", everything))?.stories)).toEqual([
    "dialog--open",
    "card--new",
    "menu--open"
  ])
  expect(
    listIds((await source.listRunStories("run-1", { text: "", group: "change", from: 1, count: 1 }))?.stories)
  ).toEqual(["menu--open"])
})

it("finds stories by the name of their component or their own, and counts all that match", async () => {
  const { source } = await openRun(
    onBranch(createChange("card--new"), createChange("card--old"), createChange("menu--new"), createStory("card--same"))
  )

  const byComponent = await source.listRunStories("run-1", { text: " CARD ", from: 0, count: 1 })

  expect(byComponent?.groups).toMatchObject({ change: 2 })
  expect(listIds(byComponent?.stories)).toEqual(["card--new"])
  expect(listIds((await source.listRunStories("run-1", { ...everything, text: "new" }))?.stories)).toEqual([
    "card--new",
    "menu--new"
  ])
  expect(await source.listRunStories("run-1", { ...everything, text: "dialog" })).toMatchObject({ stories: [] })
})

it("shows a single story, and only one that there is to review", async () => {
  const { source } = await openRun(onBranch(createChange("card--new"), createStory("icon--small")))

  expect(await source.loadRunStory("run-1", "card--new")).toMatchObject({ id: "card--new", needsDecision: true })
  expect(await source.loadRunStory("run-1", "icon--small")).toBeNull()
  expect(await source.loadRunStory("run-1", "gone")).toBeNull()
  expect(await source.loadRunStory("run-2", "card--new")).toBeNull()
})

it("lists the components of a project’s first pictures in parts", async () => {
  const { source } = await openRun(
    onBranch(createChange("card--new"), createChange("icon--new"), createChange("menu--a"))
  )

  expect(await source.loadRunOverview("run-1")).toMatchObject({ firstComponentCount: 3 })
  expect(await source.listFirstComponents("run-1", { from: 1, count: 1 })).toHaveLength(1)
})

it("shows a run that has no results yet, without any stories", async () => {
  const { author, branch, commit, project, title } = onBranch()
  const run = { id: "run-1", author, branch, commit, project, title, startedAt: new Date().toISOString() }
  const started: StartedRun = { ...run, isUploadingStorybook: false, hasStopped: false }
  const { records, source } = await openRun(null)
  await records.started?.save(started)

  expect(await source.loadRunOverview("run-1")).toMatchObject({ outcome: "capturing", readyCount: 0 })
  expect(await source.loadRunOverview("run-2")).toBeNull()
})

it("approves everything that is ready, and leaves the rest open", async () => {
  const { approve, readApproved, readSeen, source } = await openRun(
    onBranch(createStory("icon--small"), createChange("card--new"), createChange("menu--open"), failure)
  )

  await approve({ seen: await readSeen(), leavesOpen: { "menu--open": ["default"] } })

  expect(await source.loadRunOverview("run-1")).toMatchObject({ counts: { approved: 1 } })
  expect(await readApproved()).toEqual([])
})

it("approves all pictures at once when nothing else is open", async () => {
  const { approve, readApproved, readSeen, source } = await openRun(
    onBranch(createStory("icon--small"), createChange("card--new"), createChange("menu--open"))
  )

  await approve({ seen: await readSeen() })

  expect(await readApproved()).toEqual(["card--new/default", "menu--open/default"])
  expect(await source.loadRunOverview("run-1")).toMatchObject({ outcome: "approved", readyCount: 0 })
})

it("leaves open what became ready after someone opened the run", async () => {
  const { approve, readSeen, source } = await openRun(
    onBranch(createStory("icon--small"), createChange("card--new"), createChange("menu--open", { isFlaky: true }))
  )

  const seen = await readSeen()
  await source.setFlaky("run-1", ["menu--open"], false)
  await approve({ seen })

  expect(await source.loadRunStory("run-1", "menu--open")).toMatchObject({ shots: [{ verdict: null }] })
})

it("stops when a newer run has replaced the one that someone opened", async () => {
  const { approve, readApproved, readSeen, records } = await openRun(
    onBranch(createStory("icon--small"), createChange("card--new"))
  )

  const seen = await readSeen()
  await records.saveRun({ ...onBranch(createChange("card--new")), id: "run-2", startedAt: "2026-01-02T00:00:00.000Z" })

  await expect(approve({ seen })).rejects.toThrow(/A newer run replaced this one/)
  expect(await readApproved()).toEqual([])
})

it("stops when the same run has other pictures by now", async () => {
  const { approve, readApproved, readSeen, records } = await openRun(
    onBranch(createStory("icon--small"), createChange("card--new"))
  )

  const seen = await readSeen()
  await records.saveRun(onBranch(createStory("icon--small"), createChange("card--other"), createChange("menu--open")))

  await expect(approve({ seen })).rejects.toThrow(/This run has changed since you opened it/)
  await expect(approve({ seen: "all made-up" })).rejects.toThrow(/This run has changed/)
  expect(await readApproved()).toEqual([])
})

it("leaves a change open when its approved picture is gone, and approves the others", async () => {
  const blobs = imagesIn(memoryObjects())
  const gone = "b".repeat(64)

  await blobs.write(OLD, PNG.sync.write(new PNG({ width: 2, height: 2 })))

  const run = onBranch(createEdit("card--old", OLD), createEdit("menu--old", gone), createChange("icon--new"))
  const { approve, readSeen, records, source } = await openRun(run, { blobs })

  await records.updateBaselines(run, [
    { key: "card--old/default", from: null, to: { image: OLD, violations: {} } },
    { key: "menu--old/default", from: null, to: { image: gone, violations: {} } }
  ])

  // Nobody knew that one of the pictures was gone when the run was saved.
  expect(await source.loadRunOverview("run-1")).toMatchObject({ readyCount: 3 })

  await approve({ seen: await readSeen() })

  expect(await source.loadRunOverview("run-1")).toMatchObject({ counts: { approved: 2, open: 1, rejected: 0 } })
  expect(await source.loadRunStory("run-1", "menu--old")).toMatchObject({ shots: [{ verdict: null }] })
})

it("approves what is ready in a story whose new issue in another mode someone ignores", async () => {
  const inMode = (mode: string) => ({ key: `card--new/${mode}`, mode })

  const { approve, readSeen, source } = await openRun(
    onBranch(
      createStory("icon--small"),
      createChange("card--new", inMode("dark")),
      createChange("card--new", inMode("light"), { newViolations: [contrast] })
    )
  )

  const [issue] = (await source.loadRunStory("run-1", "card--new"))!.issues

  await approve(
    { seen: await readSeen() },
    { acceptedIssues: { "card--new": { [issue!.id]: "The brand color stays" } } }
  )

  expect(await source.loadRunStory("run-1", "card--new")).toMatchObject({
    shots: [
      { id: "dark", verdict: "approved" },
      { id: "light", verdict: null }
    ]
  })
})

it("stops when the same run was captured again with the same stories, even once it needs more pages", async () => {
  const names = ["card--new", "menu--open", "tabs--first", "wizard--last"]
  const again = { startedAt: "2026-01-02T00:00:00.000Z" }

  const capture = (ids: readonly string[], image: string) =>
    onBranch(createStory("icon--small"), ...ids.map((id) => createChange(id, {}, { image: `${image}-${id}` })))

  const sizes = { fewResults: 2, mostResults: 4, mostLines: 2 }
  const { approve, readApproved, readSeen, records } = await openRun(capture(names.slice(0, 2), "old"), {}, sizes)
  const seen = await readSeen()

  await records.saveRun({ ...capture(names.slice(0, 2), "new"), ...again })
  await expect(approve({ seen })).rejects.toThrow(/This run has changed since you opened it/)

  await records.saveRun({ ...capture(names, "new"), ...again })
  await expect(approve({ seen })).rejects.toThrow(/This run has changed since you opened it/)

  expect(await readApproved()).toEqual([])
})

it("has no limit for stories where a mark in one mode changes what another one needs", async () => {
  const ids = Array.from({ length: 1001 }, (_, index) => `part-${index + 1000}--only`)
  const blobs = imagesIn(memoryObjects())
  await blobs.write(OLD, PNG.sync.write(new PNG({ width: 2, height: 2 })))

  const run = onBranch(
    createStory("icon--small"),
    ...ids.flatMap((id) => [
      createEdit(id, OLD, { key: `${id}/dark`, mode: "dark", isFlaky: true }),
      createEdit(id, OLD, { key: `${id}/light`, mode: "light" })
    ])
  )

  const { approve, readSeen, records, source } = await openRun(run, { blobs })
  const approved = { image: OLD, violations: {} }
  await records.updateBaselines(
    run,
    run.results.slice(1).map(({ key }) => ({ key, from: null, to: approved }))
  )
  const before = await source.loadRunOverview("run-1")

  await approve({ seen: await readSeen() })

  expect(before?.readyCount).toBeGreaterThan(1000)
  expect(await source.loadRunOverview("run-1")).toMatchObject({ readyCount: 0, counts: { rejected: 0 } })
})

it("approves pictures with new issues only for a reason", async () => {
  const { approve, readApproved, readSeen, source } = await openRun(
    onBranch(createStory("icon--small"), createChange("card--new", {}, { newViolations: [contrast] }))
  )

  expect(await source.loadRunOverview("run-1")).toMatchObject({ readyCount: 0, heldByIssuesCount: 1 })

  await approve({ seen: await readSeen(), ignoresIssuesWith: "The brand color stays" })

  expect(await readApproved()).toEqual(["card--new/default"])
})

it("doesn’t approve anything while a comment blocks the run", async () => {
  const comment: Conversation = {
    id: "comment",
    place: null,
    messages: [],
    isUnread: false,
    isBlocking: true,
    isPartMissing: false,
    oldPicture: null,
    resolved: null,
    verdict: null
  }

  const unused = () => Promise.reject(new Error("Nothing here writes a comment."))

  const comments: LocalSourceOptions["comments"] = {
    list: async () => [comment],
    start: unused,
    update: unused,
    addMessage: unused,
    updateMessage: unused
  }

  const { approve, readApproved, readSeen } = await openRun(
    onBranch(createStory("icon--small"), createChange("card--new")),
    { comments }
  )

  await expect(approve({ seen: await readSeen() })).rejects.toThrow(/A comment blocks this approval/)
  expect(await readApproved()).toEqual([])
})

it("approves the first pictures together with the stories that fail from the start", async () => {
  const { approve, readApproved, readSeen } = await openRun(
    onBranch(createChange("card--new"), { ...failure, baseline: null })
  )

  await approve({ seen: await readSeen() }, { acceptsFailures: true })

  expect(await readApproved()).toEqual(["card--new/default", "dialog--open/default"])
})

it("finds a reviewed story at its new position after a draft approval without changing the saved run", async () => {
  const { source } = await openRun(onBranch(createChange("card--new"), failure, createChange("menu--open")))

  const result = await source.listRunStories("run-1", {
    text: "",
    group: "done",
    from: 1,
    count: 1,
    approveAll: true,
    locate: "menu--open",
    verdict: "approved"
  })

  expect(result?.position).toEqual({ group: "done", index: 1 })
  expect(listIds(result?.stories)).toEqual(["menu--open"])
  expect(await source.loadRunOverview("run-1")).toMatchObject({ waitingCount: 3, readyCount: 2 })
})
