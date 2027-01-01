import path from "node:path"
import { PNG } from "pngjs"
import { describe, expect, it, vi } from "vite-plus/test"
import { localFiles } from "../../adapters/localFiles.ts"
import { localFolder } from "../../adapters/localFolder.ts"
import { imagesIn, runsIn } from "../../adapters/objectStorage.ts"
import { DEFAULT_CHECKS } from "../../checks.ts"
import type { ImageComparison, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { saveDecisions, type Checkout } from "../../engine/decisions.ts"
import { measurePictures, pictureMeasurements } from "../../engine/measurePictures.ts"
import { createRunId } from "../../engine/runParts.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { memoryRecords } from "../../fixtures/memoryRecords.ts"
import { capturedOutcome, contrast, createResult, createRun } from "../../fixtures/results.ts"
import { createTemporaryFolder } from "../../fixtures/temporaryFolder.ts"
import { wholeSource } from "../../fixtures/wholeSource.ts"
import { changeSlices } from "../../slicedRun.ts"
import { NotImplementedError } from "../notImplemented.ts"
import { createLocalSource, type LocalSourceOptions } from "./createLocalSource.ts"

const openSource = (options: LocalSourceOptions) => wholeSource(createLocalSource(options))

/** Opens a project with one saved run. Unless a test says otherwise, the run's own branch is checked out. */
async function openRun(run: RunRecord, checkout: Checkout = run, mostRuns?: number) {
  const folder = await createTemporaryFolder()
  const records = localFiles({ baselines: path.join(folder, "baselines"), runs: path.join(folder, "runs") })
  const blobs = localFolder(path.join(folder, "images"))
  await records.saveRun(run)

  const source = openSource({
    project: "shop",
    projectDir: folder,
    configFile: null,
    blobs,
    records,
    mostRuns,
    readCheckout: async () => checkout,
    me: { name: "Kat Larsson", email: "kat@example.com" },
    findStorybook: async ({ id }) => ({ state: "ready", url: `/storybooks/${id}` })
  })

  const { project, branch, commit, environment } = run

  return {
    source,
    records,
    blobs,
    readBaselines: async () => (await records.loadBaselines({ project, branch, commit, environment }))?.entries ?? {}
  }
}

const newOutcome = {
  status: "captured",
  content: null,
  visual: { status: "new", image: "new", previous: null },
  accessibility: { status: "checked", reused: false, strict: false, violations: [] }
} satisfies StoryResult["outcome"]

function createChange(id: string, overrides: Partial<StoryResult> = {}): StoryResult {
  return createResult({
    key: `${id}/default`,
    storyId: id,
    outcome: newOutcome,
    baseline: null,
    ...overrides
  })
}

const approvedImage = "a".repeat(64)
const uncompared: ImageComparison = { status: "unavailable" }

/** A story that changed since someone approved it, usually on another computer. */
function createEdit(id: string, overrides: Partial<StoryResult> = {}): StoryResult {
  return createChange(id, {
    baseline: { image: approvedImage, violations: {} },
    outcome: {
      ...newOutcome,
      visual: { status: "changed", image: "new", baseline: approvedImage, comparison: uncompared, unstable: false }
    },
    ...overrides
  })
}

const failure = createResult({
  key: "dialog--open/default",
  storyId: "dialog--open",
  outcome: { status: "failed", reason: "play", message: "The dialog didn’t open.", image: "failed", content: null }
})

/** The same failure, once it is recorded for the main branch. */
if (failure.outcome.status !== "failed") {
  throw new Error("Expected a failed story")
}

const knownFailure: StoryResult = { ...failure, outcome: { ...failure.outcome, isKnown: true } }

describe("showing a saved run", () => {
  it("uses the picture sizes that were saved with the run", async () => {
    const run = createRun([createChange("card--new")])
    const { source } = await openRun({ ...run, pictureSizes: { new: [1280, 800] } })
    const picture = { width: 1280, height: 800 }

    expect((await source.loadRun("run-1"))?.changes[0]?.shots[0]?.after).toMatchObject(picture)
  })

  it("lists only the stories that someone has to look at", async () => {
    const inDark = createChange("card--new", { key: "card--new/dark", mode: "dark" })
    const { source } = await openRun(createRun([createResult(), createChange("card--new"), inDark, failure]))

    const run = await source.loadRun("run-1")

    expect(run).toMatchObject({ outcome: "review", counts: { changed: 3, open: 3 }, storyCount: 2 })
    expect(run?.changes.map(({ id, status }) => [id, status])).toEqual([
      ["card--new", "new"],
      ["dialog--open", "changed"]
    ])
  })

  it("previews what changed the most, and a failed story last", async () => {
    const small = createChange("icon--new", { outcome: { ...newOutcome, content: [0, 0, 20, 20] } })
    const large = createChange("card--new", { outcome: { ...newOutcome, content: [0, 0, 600, 300] } })
    const { source } = await openRun(createRun([failure, small, large]))

    const [run] = await source.listRuns()

    expect(run?.preview.map(({ id }) => id)).toEqual(["card--new", "icon--new", "dialog--open"])
  })

  it("leaves a run of named stories out of the lists, because it isn’t about the whole project", async () => {
    const { source, records } = await openRun(createRun([createChange("card"), createChange("menu")]))
    const later = { id: "run-2", startedAt: "2026-01-02T00:00:00.000Z", onlyStories: ["card"] }
    await records.saveRun({ ...createRun([createResult()]), ...later })

    expect((await source.listRuns()).map(({ id }) => id)).toEqual(["run-1"])
    expect(await source.loadProject()).toMatchObject({ mainRunId: "run-1", storyCount: 2 })
    expect(await source.loadRun("run-2")).toMatchObject({ id: "run-2" })
  })

  it("reads only the started runs that have no results yet and belong into the list", async () => {
    const runs = runsIn(memoryObjects())
    const load = vi.spyOn(runs.started, "load")
    const idAt = (minutesAgo: number) => createRunId(new Date(Date.now() - minutesAgo * 60_000))
    const [capturing, second, first, forgotten] = [1, 2, 3, 4].map(idAt)

    for (const id of [capturing!, second!, first!, forgotten!]) {
      const { project, branch, commit, title, author } = createRun([])
      const run = { id, project, branch, commit, title, author, startedAt: new Date().toISOString() }
      await runs.started.save({ ...run, isUploadingStorybook: false, hasStopped: false })
    }

    await runs.saveRun({ ...createRun([createResult()]), id: first!, branch: "cards" })
    await runs.saveRun({ ...createRun([createResult()]), id: second!, branch: "buttons" })

    const source = openSource({
      project: "shop",
      projectDir: "",
      configFile: null,
      blobs: imagesIn(memoryObjects()),
      records: { ...memoryRecords(), ...runs },
      mostRuns: 2,
      readCheckout: async (run) => run,
      me: null,
      findStorybook: async () => ({ state: "missing" })
    })

    const listed = await source.listRuns()

    expect(listed.map(({ id, outcome }) => [id, outcome])).toEqual([
      [capturing, "capturing"],
      [second, "unchanged"],
      [first, "unchanged"]
    ])
    expect(load.mock.calls).toEqual([[capturing]])
  })

  it("finds a run only by its ID, and never by a path to it", async () => {
    const { source } = await openRun(createRun([createResult()]))

    expect(await source.loadRun("run-1")).toMatchObject({ id: "run-1" })
    expect(await source.loadRun("../runs/run-1")).toBeNull()
    expect(await source.loadRun("run-2")).toBeNull()
  })

  it("previews a few of its stories when nothing changed, the largest of each kind", async () => {
    const createStory = (id: string, title: string, width: number) =>
      createResult({
        key: `${id}/default`,
        storyId: id,
        title,
        outcome: {
          ...newOutcome,
          visual: { status: "unchanged", image: id, unstable: false },
          content: [0, 0, width, 9]
        }
      })

    const { source } = await openRun(
      createRun([
        createStory("button--small", "Button", 20),
        createStory("button--large", "Button", 90),
        createStory("link--only", "Link", 50),
        createStory("dialog--open", "Dialog", 40)
      ])
    )

    const [run] = await source.listRuns()

    expect(run?.preview.map(({ id }) => id).toSorted()).toEqual(["button--large", "dialog--open", "link--only"])
    expect(run).toMatchObject({ outcome: "unchanged", counts: { changed: 0 } })
  })

  it("says that nothing changed when every story matches", async () => {
    const { source } = await openRun(createRun([createResult()]))

    expect(await source.listRuns()).toMatchObject([{ id: "run-1", outcome: "unchanged", counts: { changed: 0 } }])
  })
})

describe("a story that already fails on main", () => {
  it("stays visible, but isn’t one of the changes to decide on", async () => {
    const { source } = await openRun(createRun([createResult(), createChange("card--new"), knownFailure]))

    const run = await source.loadRun("run-1")

    expect(run).toMatchObject({ outcome: "review", counts: { changed: 1, open: 1, rejected: 0 } })
    expect(run?.changes).toMatchObject([
      { id: "card--new", needsDecision: true, failsOnMain: false },
      {
        id: "dialog--open",
        needsDecision: false,
        failsOnMain: true,
        shots: [{ toDecide: null, verdict: null, test: { hasFailed: true } }]
      }
    ])
    expect(run?.preview.map(({ id }) => id)).toEqual(["card--new"])
  })

  it("doesn’t keep a run or its component waiting for a review", async () => {
    const { source } = await openRun(createRun([createResult(), knownFailure]))

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "unchanged", changes: [{ id: "dialog--open" }] })
    expect((await source.listComponents()).map(({ isInReview }) => isInReview)).toEqual([false, false])
  })

  it("doesn’t hold back the approval of other stories", async () => {
    const { source, readBaselines } = await openRun(createRun([createChange("card--new"), knownFailure]))

    await source.submitReview("run-1", {
      verdicts: { "card--new": { default: "approved" } },
      acceptedIssues: {},
      note: ""
    })

    expect(await readBaselines()).toEqual({ "card--new/default": { image: "new", violations: {} } })
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved", counts: { approved: 1, rejected: 0 } })
  })

  it("doesn’t hold back its own change in another mode, but a new failure there does", async () => {
    const small = { key: "dialog--open/phone", mode: "phone" }
    const changedToo = createChange("dialog--open", small)

    const failsToo = createResult({
      ...failure,
      ...small,
      outcome: { status: "failed", reason: "render", message: "No theme.", image: null, content: null, isKnown: false }
    })

    const mixed = await openRun(createRun([knownFailure, changedToo]))
    const worse = await openRun(createRun([knownFailure, failsToo]))
    const approve = { verdicts: { "dialog--open": { phone: "approved" } }, acceptedIssues: {}, note: "" } as const

    expect((await mixed.source.loadRun("run-1"))?.changes).toMatchObject([
      { status: "new", needsDecision: true, failsOnMain: true, shots: [{ toDecide: null }, { toDecide: "picture" }] }
    ])
    await mixed.source.submitReview("run-1", approve)
    expect(await mixed.readBaselines()).toEqual({ "dialog--open/phone": { image: "new", violations: {} } })

    expect((await worse.source.loadRun("run-1"))?.changes).toMatchObject([
      {
        needsDecision: true,
        failsOnMain: false,
        failure: { details: "No theme." },
        shots: [{ test: { hasFailed: true } }, { test: null }]
      }
    ])
    await expect(worse.source.submitReview("run-1", approve)).rejects.toThrow(/failed, so it can’t be approved/)
  })
})

describe("the first pictures of a project", () => {
  const broken = { ...failure, baseline: null }
  const onBranch = (...results: StoryResult[]) => ({ ...createRun(results), branch: "add-refracto" })
  const approved = { verdicts: { "card--new": { default: "approved" } }, acceptedIssues: {}, note: "" } as const
  const recorded = { image: null, violations: {}, failure: { reason: "play", message: "The dialog didn’t open." } }

  it("are only those of a run that found nothing approved", async () => {
    const isFirst = async (run: RunRecord) => (await (await openRun(run)).source.loadRun("run-1"))?.isFirst

    expect(await isFirst(onBranch(createChange("card--new"), broken))).toBe(true)
    expect(await isFirst(onBranch(createChange("card--new"), createResult()))).toBe(false)
    expect(await isFirst({ ...onBranch(createChange("card--new")), onlyStories: ["card--new"] })).toBe(false)
  })

  it("aren’t those of a run after a browser update, when everything approved before it fails", async () => {
    if (failure.outcome.status !== "failed") {
      throw new Error("Expected a failed story")
    }

    const failsNow: StoryResult = { ...failure, outcome: { ...failure.outcome, hasEarlierBaseline: true } }
    const { source, readBaselines } = await openRun(onBranch(createChange("card--new"), failsNow))

    expect((await source.loadRun("run-1"))?.isFirst).toBe(false)
    await expect(source.submitReview("run-1", { ...approved, acceptsFailures: true })).rejects.toThrow(
      /Only the first pictures/
    )
    expect(await readBaselines()).toEqual({})
  })

  it("can be approved together with the stories that fail from the start", async () => {
    const { source, readBaselines } = await openRun(onBranch(createChange("card--new"), broken))
    await source.submitReview("run-1", { ...approved, acceptsFailures: true })

    expect(await readBaselines()).toEqual({
      "card--new/default": { image: "new", violations: {} },
      "dialog--open/default": recorded
    })
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved" })
  })

  it("count from now on, while a story that still fails stays open", async () => {
    const { source, readBaselines } = await openRun(onBranch(createChange("card--new"), broken))
    await source.submitReview("run-1", approved)

    expect(await readBaselines()).toEqual({ "card--new/default": { image: "new", violations: {} } })
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "review", counts: { approved: 1, open: 1 } })
  })

  it("keep every note, while the rest stays open", async () => {
    const { source } = await openRun(onBranch(createChange("card--new"), createChange("menu--open"), broken))
    await source.submitReview("run-1", { ...approved, note: "The video is known to be slow." })
    await source.submitReview("run-1", { ...approved, verdicts: { "menu--open": { default: "approved" } } })
    await source.submitReview("run-1", { ...approved, verdicts: {}, acceptsFailures: true, note: "Done." })
    const conversations = await source.listConversations("run-1")

    expect(conversations.map(({ id, messages: [message] }) => [id, message?.text])).toEqual([
      ["approval-1", "The video is known to be slow."],
      ["review", "Done."]
    ])
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved" })
  })

  it("count also when one failure is recorded and another problem can’t be", async () => {
    const strict = createChange("menu--open", {
      outcome: {
        ...newOutcome,
        accessibility: { status: "checked", reused: false, strict: true, violations: [{ ...contrast, isNew: true }] }
      }
    })

    const { source, readBaselines } = await openRun(onBranch(createChange("card--new"), broken, strict))
    await source.submitReview("run-1", { ...approved, acceptsFailures: true })

    expect(Object.keys(await readBaselines()).toSorted()).toEqual(["card--new/default", "dialog--open/default"])
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "review", counts: { open: 1 } })
  })

  it("wait like in any other run once someone rejects one", async () => {
    const { source, readBaselines } = await openRun(onBranch(createChange("card--new"), createChange("menu--open")))
    await source.submitReview("run-1", {
      ...approved,
      verdicts: { ...approved.verdicts, "menu--open": { default: "rejected" } }
    })

    expect(await readBaselines()).toEqual({})
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "rejected" })
  })

  it("are the only ones that can excuse a failure", async () => {
    const { source, readBaselines } = await openRun(onBranch(createChange("card--new"), createResult(), broken))

    await expect(source.submitReview("run-1", { ...approved, acceptsFailures: true })).rejects.toThrow(
      /Only the first pictures/
    )
    expect(await readBaselines()).toEqual({})
  })
})

describe("a flaky story", () => {
  const violations = [{ ...contrast, isNew: true }]
  const { visual } = capturedOutcome(createEdit("card--default"))

  /** Opens a run whose stories still have the baselines that it compared them with, and whose pictures are all here. */
  async function openWithBaselines(...results: StoryResult[]) {
    const run = createRun(results)
    const project = await openRun(run)
    await project.records.updateBaselines(
      run,
      results.map(({ key, baseline }) => ({ key, from: null, to: baseline }))
    )
    await Promise.all([approvedImage, "new"].map((image) => project.blobs.write(image, new Uint8Array(24))))

    return project
  }

  it("stays visible after someone marks it, and waits for nobody", async () => {
    const { source, readBaselines } = await openWithBaselines(createEdit("card--default"), failure)

    await source.setFlaky("run-1", ["card--default", "dialog--open"], true)

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "unchanged",
      counts: { changed: 0, open: 0 },
      changes: [
        { id: "card--default", needsDecision: true, flaky: { evidence: null }, shots: [{ isUncompared: false }] },
        { id: "dialog--open", needsDecision: true, flaky: { evidence: null }, shots: [{ test: { hasFailed: true } }] }
      ]
    })
    expect(await readBaselines()).toMatchObject({ "card--default/default": { image: approvedImage, flaky: true } })
    expect((await source.listComponents()).map(({ hasFlakyStory }) => hasFlakyStory)).toEqual([true, true])
    expect((await source.loadComponent("card"))?.stories).toMatchObject([{ isFlaky: true }])
  })

  it("needs a review again once someone takes the mark away", async () => {
    const { source } = await openWithBaselines(createEdit("card--default"))
    await source.setFlaky("run-1", ["card--default"], true)
    await source.setFlaky("run-1", ["card--default"], false)

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "review",
      counts: { changed: 1, open: 1 },
      changes: [{ flaky: null }]
    })
  })

  it("can be approved like any other, and stays flaky", async () => {
    const { source, readBaselines } = await openWithBaselines(createEdit("card--default"))
    await source.setFlaky("run-1", ["card--default"], true)

    await source.submitReview("run-1", {
      verdicts: { "card--default": { default: "approved" } },
      acceptedIssues: {},
      note: ""
    })

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "approved",
      counts: { changed: 1, approved: 1, open: 0 },
      changes: [{ shots: [{ verdict: "approved" }], flaky: { evidence: null } }]
    })
    expect(await readBaselines()).toEqual({
      "card--default/default": { image: "new", violations: {}, flaky: true }
    })
  })

  it("sends the run back when someone rejects it", async () => {
    const { source, readBaselines } = await openWithBaselines(createEdit("card--default"))
    await source.setFlaky("run-1", ["card--default"], true)

    await source.submitReview("run-1", {
      verdicts: { "card--default": { default: "rejected" } },
      acceptedIssues: {},
      note: "The edge is gone"
    })

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "rejected",
      changes: [{ shots: [{ verdict: "rejected" }] }]
    })
    expect(await readBaselines()).toMatchObject({ "card--default/default": { image: approvedImage, flaky: true } })
  })

  it("can have its new violations accepted without its picture becoming the baseline", async () => {
    const accessibility = { status: "checked", reused: false, strict: false, violations } as const

    const { source, readBaselines } = await openWithBaselines(
      createEdit("card--default", { outcome: { ...newOutcome, visual, accessibility } })
    )

    await source.setFlaky("run-1", ["card--default"], true)
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "review", counts: { open: 1 } })

    await source.submitReview("run-1", {
      verdicts: {},
      acceptedIssues: { "card--default": { [contrast.rule]: "The brand needs this color" } },
      note: ""
    })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved" })
    expect(await readBaselines()).toEqual({
      "card--default/default": { image: approvedImage, violations: { "color-contrast": 2 }, flaky: true }
    })
  })

  it("still needs a decision about a mode that was removed, and stays flaky in the others", async () => {
    const removed = createEdit("card--default", {
      key: "card--default/phone",
      mode: "phone",
      outcome: { status: "removed" }
    })

    const { source, readBaselines } = await openWithBaselines(createEdit("card--default"), removed)
    await source.setFlaky("run-1", ["card--default"], true)
    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "review",
      counts: { open: 1 },
      changes: [{ flaky: { evidence: null }, shots: [{ isRemoved: false }, { id: "phone", isRemoved: true }] }]
    })

    await source.submitReview("run-1", {
      verdicts: { "card--default": { default: "approved", phone: "approved" } },
      acceptedIssues: {},
      note: ""
    })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved" })
    expect(await readBaselines()).toEqual({
      "card--default/default": { image: "new", violations: {}, flaky: true }
    })
  })

  it("can’t be one that failed before it ever had an approved picture", async () => {
    const { source, readBaselines } = await openWithBaselines({ ...failure, baseline: null })

    await expect(source.setFlaky("run-1", ["dialog--open"], true)).rejects.toThrow("dialog--open can’t be flaky")

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "review",
      changes: [{ status: "changed", flaky: null, shots: [{ isNew: true, hasFailed: true }] }]
    })
    expect(JSON.stringify(await readBaselines())).not.toContain("flaky")
  })

  it("waits for nobody when it fails right after a browser upgrade", async () => {
    const { source } = await openRun(createRun([{ ...failure, baseline: null, isFlaky: true }]))

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "unchanged",
      counts: { open: 0 },
      changes: [{ flaky: { evidence: null }, shots: [{ before: null, isNew: false }] }]
    })
  })

  it("still needs a decision about a mode that has no approved picture, and stays flaky in the others", async () => {
    const added = createChange("card--default", { key: "card--default/dark", mode: "dark" })
    const { source, readBaselines } = await openWithBaselines(createEdit("card--default"), added)
    await source.setFlaky("run-1", ["card--default"], true)
    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "review",
      counts: { open: 1 },
      changes: [{ flaky: { evidence: null } }]
    })

    await source.submitReview("run-1", {
      verdicts: { "card--default": { dark: "approved" } },
      acceptedIssues: {},
      note: ""
    })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved" })
    expect(await readBaselines()).toEqual({
      "card--default/dark": { image: "new", violations: {} },
      "card--default/default": { image: approvedImage, violations: {}, flaky: true }
    })
  })

  it("needs a review when a mode without the mark changes, until someone marks that one too", async () => {
    const { source } = await openWithBaselines(
      createEdit("card--default", { isFlaky: true }),
      createEdit("card--default", { key: "card--default/dark", mode: "dark" })
    )

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "review",
      counts: { open: 1 },
      changes: [{ flaky: null }]
    })

    await source.setFlaky("run-1", ["card--default"], true)

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "unchanged",
      counts: { open: 0 },
      changes: [{ flaky: { evidence: null } }]
    })
  })

  it("has to be in the run", async () => {
    const { source } = await openRun(createRun([createResult()]))

    await expect(source.setFlaky("run-1", ["card--default"], true)).rejects.toThrow("no story called card--default")
    await expect(source.setFlaky("run-2", ["button--primary"], true)).rejects.toThrow("isn’t on this computer")
  })
})

it("lists its own project, with the runs that wait for a review", async () => {
  const { source } = await openRun(createRun([createChange("card--default")]))

  expect(await source.listProjects("")).toMatchObject([
    {
      name: null,
      teams: [],
      projects: [{ name: "shop", isOpen: true, storyCount: 1, newestRun: { outcome: "review" }, waiting: { count: 1 } }]
    }
  ])
  expect(await source.listProjects("sho")).toMatchObject([{ projects: [{ name: "shop" }] }])
  expect(await source.listProjects("nowhere")).toMatchObject([{ projects: [] }])
  expect(await source.loadTeamProjects("none")).toBeNull()
})

it("finds the Storybook of each run, and of the one that the library shows", async () => {
  const { source, records } = await openRun(createRun([createResult()]))
  await records.saveRun({ ...createRun([createResult()]), id: "run-2", branch: "cards" })

  expect(await source.loadProject()).toMatchObject({ mainRunId: "run-1", storybook: { url: "/storybooks/run-1" } })
  expect(await source.loadRun("run-2")).toMatchObject({ storybook: { url: "/storybooks/run-2" } })
})

describe("a run whose pull request is closed", () => {
  const approve = { verdicts: { "card--default": { default: "approved" as const } }, acceptedIssues: {}, note: "" }
  const run = { ...createRun([createChange("card--default")]), branch: "cards" }

  it("doesn’t wait for a review anymore, and takes no decisions", async () => {
    const { source, records } = await openRun({ ...run, isClosed: true })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "closed", replacedBy: null })
    expect(await source.listProjects("")).toMatchObject([{ projects: [{ waiting: null }] }])
    await expect(source.submitReview("run-1", approve)).rejects.toThrow(/merged or closed/)
    await expect(source.setFlaky("run-1", ["card--default"], true)).rejects.toThrow(/merged or closed/)
    expect(await records.loadRun("run-1")).toEqual({ ...run, isClosed: true })
  })

  it("still counts as replaced once a newer run has results", async () => {
    const { source, records } = await openRun({ ...run, isClosed: true })
    await records.saveRun({ ...run, id: "run-2", startedAt: "2027-01-01T00:00:00.000Z" })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "replaced", replacedBy: "run-2" })
  })

  it("keeps an answer that it got before", async () => {
    const { source } = await openRun({ ...run, isClosed: true, results: [createResult()] })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "unchanged" })
  })
})

describe("taking a review back", () => {
  const approveCard = { verdicts: { "card--new": { default: "approved" } }, acceptedIssues: {}, note: "Nice" } as const

  it("lets the run wait for a review again, without its note", async () => {
    const { source, readBaselines } = await openRun(createRun([createResult(), createChange("card--new")]))
    expect(await source.loadRun("run-1")).toMatchObject({ canChangeReview: false })

    await source.submitReview("run-1", approveCard)
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved", canChangeReview: true })

    await source.withdrawReview("run-1")

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "review",
      canChangeReview: false,
      counts: { open: 1, approved: 0 }
    })
    expect(await source.listConversations("run-1")).toEqual([])
    expect(await readBaselines()).toEqual({})
  })

  it("is refused once a newer run replaced this one, or its pull request is closed", async () => {
    const run = createRun([createResult(), createChange("card--new")])
    const { source, records, readBaselines } = await openRun(run)
    await source.submitReview("run-1", approveCard)
    await records.updateRun("run-1", async (sliced) => changeSlices(sliced, (saved) => ({ ...saved, isClosed: true })))

    await expect(source.withdrawReview("run-1")).rejects.toThrow("merged or closed")

    await records.saveRun({ ...run, id: "run-2", title: "Newer", startedAt: "2026-02-01T00:00:00.000Z" })

    await expect(source.withdrawReview("run-1")).rejects.toThrow("“Newer”")
    expect(Object.keys(await readBaselines())).toEqual(["card--new/default"])
  })
})

describe("a run whose branch has a newer one", () => {
  const issue = createResult({
    key: "button--primary/default",
    storyId: "button--primary",
    title: "Button",
    outcome: {
      ...newOutcome,
      accessibility: { status: "checked", reused: false, strict: false, violations: [{ ...contrast, isNew: true }] }
    },
    baseline: null
  })

  /** The older run changes more than the newer one, which starts a day later. */
  async function openTwoRuns(mostRuns?: number) {
    const older = { ...createRun([createChange("card--default"), issue]), branch: "cards" }
    const approved = { ...createRun([createResult({ title: "Button" })]), id: "run-0", branch: "main" }

    const { source, records, blobs } = await openRun(
      { ...older, startedAt: "2026-07-01T10:00:00.000Z" },
      undefined,
      mostRuns
    )

    await records.saveRun({ ...approved, startedAt: "2026-06-01T10:00:00.000Z" })
    await blobs.write("new", new Uint8Array(24))

    return {
      source,
      records,
      addNewer: () =>
        records.saveRun({
          ...older,
          id: "run-2",
          startedAt: "2026-07-02T10:00:00.000Z",
          results: [createChange("card--default")]
        })
    }
  }

  it("doesn’t wait for a review anymore, and says which one replaced it", async () => {
    const { source, addNewer } = await openTwoRuns()
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "review", replacedBy: null })

    await addNewer()

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "replaced", replacedBy: "run-2" })
    expect(await source.loadRun("run-2")).toMatchObject({ outcome: "review", replacedBy: null })
    expect((await source.listRuns()).map(({ id, outcome }) => [id, outcome])).toEqual([
      ["run-2", "review"],
      ["run-1", "replaced"],
      ["run-0", "unchanged"]
    ])
    expect(await source.listProjects("")).toMatchObject([{ projects: [{ waiting: { count: 1 } }] }])
  })

  it("takes no decisions anymore, not even from a page that was open before", async () => {
    const { source, records, addNewer } = await openTwoRuns()
    await addNewer()
    const before = await records.loadRun("run-1")
    const approve = { verdicts: { "card--default": { default: "approved" as const } }, acceptedIssues: {}, note: "" }

    await expect(source.submitReview("run-1", approve)).rejects.toThrow(/newer run replaced this one: “Bigger buttons”/)
    await expect(source.setFlaky("run-1", ["card--default"], true)).rejects.toThrow(/newer run replaced this one/)

    expect(await records.loadRun("run-1")).toEqual(before)
  })

  it("takes none either when the list of runs is too short to show them", async () => {
    const { source, records, addNewer } = await openTwoRuns(1)
    await addNewer()
    await records.saveRun({ ...createRun([]), id: "run-3", branch: "other", startedAt: "2026-07-03T10:00:00.000Z" })
    const approve = { verdicts: { "card--default": { default: "approved" as const } }, acceptedIssues: {}, note: "" }

    expect((await source.listRuns()).map(({ id }) => id)).toEqual(["run-3"])
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "replaced", replacedBy: "run-2" })
    expect(await source.loadRun("run-2")).toMatchObject({ outcome: "review", replacedBy: null })
    await expect(source.submitReview("run-1", approve)).rejects.toThrow(/newer run replaced this one/)
  })

  it("has nothing to do with a run of a few named stories, whichever is newer", async () => {
    const { source, records, addNewer } = await openTwoRuns()
    const full = (await records.loadRun("run-1"))!
    const approve = { verdicts: { "card--default": { default: "approved" as const } }, acceptedIssues: {}, note: "" }
    await records.saveRun({ ...full, id: "named", startedAt: "2026-07-01T11:00:00.000Z", onlyStories: ["card"] })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "review", replacedBy: null })

    await addNewer()

    expect(await source.loadRun("named")).toMatchObject({ outcome: "review", replacedBy: null })
    await expect(source.submitReview("named", approve)).resolves.toBeUndefined()
  })

  it("isn’t what the library and the accessibility page call open", async () => {
    const { source, addNewer } = await openTwoRuns()
    expect(await source.loadComponent("button")).toMatchObject({ isInReview: true, openChange: { runId: "run-1" } })
    expect(await source.loadAccessibility()).toMatchObject({ stopped: { runId: "run-1" } })

    await addNewer()

    expect(await source.loadComponent("button")).toMatchObject({ isInReview: false, openChange: null })
    expect(await source.loadAccessibility()).toMatchObject({ stopped: null })
  })

  it("isn’t open anywhere either once its pull request is closed", async () => {
    const { source, records } = await openTwoRuns()
    const findOpen = async () => (await source.loadSearchable()).stories.flatMap(({ openChange }) => openChange ?? [])
    expect(await findOpen()).toContainEqual(expect.objectContaining({ runId: "run-1" }))

    await records.saveRun({ ...(await records.loadRun("run-1"))!, isClosed: true })

    expect(await findOpen()).toEqual([])
    expect((await source.listComponents()).some(({ isInReview }) => isInReview)).toBe(false)
    expect(await source.loadComponent("button")).toMatchObject({ isInReview: false, openChange: null })
    expect(await source.loadAccessibility()).toMatchObject({ stopped: null })
  })
})

describe("what a search can find", () => {
  it("has every story of the main branch once, and says which run asks about it", async () => {
    const dialog = createResult({ key: "dialog--open/default", storyId: "dialog--open", title: "Overlays/Dialog" })
    const dark = { ...dialog, key: "dialog--open/dark" }

    const main = {
      ...createRun([dialog, dark]),
      id: "run-1",
      branch: "main",
      startedAt: "2026-07-20T10:00:00.000Z"
    }

    const { source, records } = await openRun(main)
    await records.saveRun({
      ...createRun([dialog, createChange("tabs--new", { title: "Navigation/Tabs" })]),
      id: "run-2",
      branch: "ada/tabs",
      startedAt: "2026-07-21T10:00:00.000Z"
    })

    const { projects, teams, stories, runs, components } = await source.loadSearchable()

    expect(stories).toMatchObject([
      { id: "dialog--open", component: { id: "dialog", name: "Dialog", kind: "Overlays" }, openChange: null },
      { id: "tabs--new", openChange: { runId: "run-2", changeId: "tabs--new" } }
    ])
    expect(projects).toMatchObject([{ project: { name: "shop", isOpen: true }, teams: [] }])
    expect(teams).toEqual([])
    expect(runs.map(({ id }) => id)).toEqual(["run-2", "run-1"])
    expect(components.map(({ name }) => name)).toContain("Dialog")
  })

  it.each([
    ["the picture still waits", { image: null, violations: "accepted" }, "run-1"],
    ["the issues still wait", { image: "accepted", violations: null }, "run-1"],
    ["everything is accepted", { image: "accepted", violations: "accepted" }, null]
  ] as const)("says whether a run asks about a story when %s", async (_case, decisions, runId) => {
    const story = createChange("card--new", {
      decisions,
      outcome: {
        ...newOutcome,
        accessibility: { ...newOutcome.accessibility, violations: [{ ...contrast, isNew: true }] }
      }
    })

    const { source } = await openRun(createRun([story]))
    const { stories } = await source.loadSearchable()

    expect(stories.find(({ id }) => id === "card--new")?.openChange?.runId ?? null).toBe(runId)
  })

  it("leaves out a commit’s ID when the project isn’t in a git repository", async () => {
    const commit = "3f2a91c0d4e5b6a7f8091a2b3c4d5e6f70819203"
    const withGit = await openRun({ ...createRun([]), branch: "main", commit, title: "Round the corners" })

    const withoutGit = await openRun({
      ...createRun([]),
      branch: "unknown",
      commit: "unknown",
      title: null
    })

    expect(await withGit.source.listRuns()).toMatchObject([{ commit: { id: commit, title: "Round the corners" } }])
    expect(await withoutGit.source.listRuns()).toMatchObject([{ commit: { id: null, title: "Run on unknown" } }])
  })

  it("names a run after its pull request, not after its newest commit", async () => {
    const pullRequest = { number: 7, url: "https://example.com/7", title: "Rounder buttons" }
    const { source } = await openRun({ ...createRun([]), title: "Merge main", pullRequest })

    expect(await source.listRuns()).toMatchObject([{ title: "Rounder buttons", commit: { title: "Merge main" } }])
  })
})

describe("the people to ask for an approval", () => {
  const review = (name: string, day: number) => ({
    reviewer: { name, email: `${name}@example.com` },
    submittedAt: `2026-01-0${day}T00:00:00.000Z`,
    note: ""
  })

  it("are the last few who approved something, without those who can't anymore", async () => {
    const records = memoryRecords()
    const accepted = createResult({ decisions: { image: "accepted", violations: null } })

    for (const [index, name] of ["ada", "bob", "cleo", "dan", "eve"].entries()) {
      await records.saveRun({ ...createRun([accepted]), id: `run-${index}`, review: review(name, index + 1) })
    }

    const open = (keepApprovers?: LocalSourceOptions["keepApprovers"]) =>
      openSource({
        project: "shop",
        projectDir: "shop",
        configFile: null,
        blobs: imagesIn(memoryObjects()),
        records,
        readCheckout: async (run) => run,
        me: null,
        findStorybook: async () => ({ state: "missing" }),
        keepApprovers
      })

    const namesFrom = async (source: ReturnType<typeof open>) =>
      (await source.listApprovers()).map(({ person }) => person.name)

    expect(await namesFrom(open())).toEqual(["eve", "dan", "cleo"])
    expect(await namesFrom(open(async (all) => all.filter(({ person }) => person.name !== "eve")))).toEqual([
      "dan",
      "cleo",
      "bob"
    ])
  })
})

describe("submitting a review", () => {
  it("makes approved pictures the new baselines, and remembers who approved them", async () => {
    const { source, records, readBaselines } = await openRun(createRun([createChange("card--new")]))

    await source.submitReview("run-1", {
      verdicts: { "card--new": { default: "approved" } },
      acceptedIssues: {},
      note: "Nice"
    })

    expect(await readBaselines()).toMatchObject({ "card--new/default": { image: "new" } })
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved" })
    expect((await records.loadRun("run-1"))?.review).toMatchObject({
      reviewer: { name: "Kat Larsson" },
      note: "Nice"
    })
  })

  it("changes no baseline when one story is rejected, and saves every decision with the run", async () => {
    const { source, records, readBaselines } = await openRun(
      createRun([createChange("card--new"), createChange("icon--new")])
    )

    await source.submitReview("run-1", {
      verdicts: { "card--new": { default: "approved" }, "icon--new": { default: "rejected" } },
      acceptedIssues: {},
      note: "The icon is blurry"
    })

    expect(await readBaselines()).toEqual({})
    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "rejected",
      counts: { approved: 1, rejected: 1, open: 0 }
    })
    expect((await records.loadRun("run-1"))?.review?.note).toBe("The icon is blurry")
  })

  it("changes no baseline when the only rejected story is one that failed", async () => {
    const { source, readBaselines } = await openRun(createRun([createChange("card--new"), failure]))

    await source.submitReview("run-1", {
      verdicts: { "card--new": { default: "approved" }, "dialog--open": { default: "rejected" } },
      acceptedIssues: {},
      note: "The dialog is broken"
    })

    expect(await readBaselines()).toEqual({})
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "rejected" })
  })

  it("takes back what someone accepted in the terminal when the review rejects it", async () => {
    const run = createRun([createEdit("card--default"), createChange("icon--new")])
    const { source, records, readBaselines } = await openRun(run)
    const approved = { image: approvedImage, violations: {} }
    await records.updateBaselines(run, [{ key: "card--default/default", from: null, to: approved }])
    await saveDecisions(records, run, [{ key: "card--default/default", part: "image", decision: "accepted" }], run)
    expect(await readBaselines()).toMatchObject({ "card--default/default": { image: "new" } })

    await source.submitReview("run-1", {
      verdicts: { "card--default": { default: "rejected" }, "icon--new": { default: "approved" } },
      acceptedIssues: {},
      note: "The card is too wide"
    })

    expect(await readBaselines()).toEqual({ "card--default/default": approved })
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "rejected", counts: { approved: 1, rejected: 1 } })
  })

  it("doesn’t show the pictures of a rejected review as approved", async () => {
    const { source, blobs } = await openRun(createRun([createEdit("card--default"), createChange("icon--new")]))
    await Promise.all([blobs.write(approvedImage, new Uint8Array(24)), blobs.write("new", new Uint8Array(24))])

    await source.submitReview("run-1", {
      verdicts: { "card--default": { default: "approved" }, "icon--new": { default: "rejected" } },
      acceptedIssues: {},
      note: "The icon is blurry"
    })

    expect(await source.loadComponent("card")).toMatchObject({
      changedAt: null,
      versions: [],
      stories: [{ pictures: { default: { url: `/api/pictures/${approvedImage}` } } }]
    })
  })

  it.each(["before", "after"])(
    "shows a picture as approved when someone accepted it in the terminal %s a review with a rejection",
    async (moment) => {
      const key = "card--default/default"
      const run = createRun([createEdit("card--default"), createChange("icon--new")])
      const { source, records, blobs, readBaselines } = await openRun(run)
      await records.updateBaselines(run, [{ key, from: null, to: { image: approvedImage, violations: {} } }])
      await Promise.all([blobs.write(approvedImage, new Uint8Array(24)), blobs.write("new", new Uint8Array(24))])
      const acceptInTerminal = () => saveDecisions(records, run, [{ key, part: "image", decision: "accepted" }], run)

      if (moment === "before") {
        await acceptInTerminal()
      }

      await source.submitReview("run-1", {
        verdicts: { "card--default": { default: "approved" }, "icon--new": { default: "rejected" } },
        acceptedIssues: {},
        note: "The icon is blurry"
      })

      if (moment === "after") {
        await acceptInTerminal()
      }

      expect(await readBaselines()).toEqual({ [key]: { image: "new", violations: {} } })
      expect(await source.loadComponent("card")).toMatchObject({
        versions: [{ id: "run-1" }],
        stories: [{ pictures: { default: { url: "/api/pictures/new" } } }]
      })
    }
  )

  it("decides on each mode of a story by itself", async () => {
    const dark = createEdit("card--default", { key: "card--default/dark", mode: "dark" })
    const { visual } = capturedOutcome(createResult())

    const same = createEdit("card--default", {
      key: "card--default/phone",
      mode: "phone",
      outcome: { ...newOutcome, visual }
    })

    const { source, records, blobs } = await openRun(createRun([createEdit("card--default"), dark, same]))
    await Promise.all([blobs.write(approvedImage, new Uint8Array(24)), blobs.write("new", new Uint8Array(24))])
    expect(await source.loadRun("run-1")).toMatchObject({
      counts: { changed: 2, open: 2 },
      changes: [{ shots: [{ toDecide: "picture" }, { toDecide: "picture" }, { id: "phone", toDecide: null }] }]
    })

    await source.submitReview("run-1", {
      verdicts: { "card--default": { default: "approved", dark: "rejected" } },
      acceptedIssues: {},
      note: "Too dark"
    })

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "rejected",
      counts: { changed: 2, approved: 1, rejected: 1, open: 0 },
      changes: [{ shots: [{ verdict: "rejected" }, { verdict: "approved" }, { verdict: null }] }]
    })
    expect((await records.loadRun("run-1"))?.results.map(({ decisions }) => decisions.image)).toEqual([
      "rejected",
      "accepted",
      null
    ])
  })

  it("stays open while one of a story’s modes has no decision", async () => {
    const dark = createChange("card--new", { key: "card--new/dark", mode: "dark" })
    const { source } = await openRun(createRun([createChange("card--new"), dark]))

    await source.submitReview("run-1", {
      verdicts: { "card--new": { default: "approved" } },
      acceptedIssues: {},
      note: ""
    })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "review", counts: { approved: 1, open: 1 } })
  })

  it("settles a mode that only has new issues once each of them is ignored", async () => {
    const { visual } = capturedOutcome(createResult())

    const accessibility = {
      status: "checked",
      reused: false,
      strict: false,
      violations: [{ ...contrast, isNew: true }]
    } as const

    const run = createRun([createEdit("card--default", { outcome: { ...newOutcome, visual, accessibility } })])
    const { source, records } = await openRun(run)
    const baseline = { image: approvedImage, violations: {} }
    await records.updateBaselines(run, [{ key: "card--default/default", from: null, to: baseline }])
    expect(await source.loadRun("run-1")).toMatchObject({
      counts: { changed: 1, open: 1 },
      changes: [{ shots: [{ toDecide: "issues", isChanged: false }] }]
    })

    await source.submitReview("run-1", {
      verdicts: {},
      acceptedIssues: { "card--default": { [contrast.rule]: "The brand needs this color" } },
      note: ""
    })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved", counts: { approved: 1, open: 0 } })
    expect((await records.loadRun("run-1"))?.results).toMatchObject([
      { ignoreReasons: { [contrast.rule]: "The brand needs this color" } }
    ])
  })

  it("shows an issue that was ignored in the terminal, and keeps its reason when the picture is approved", async () => {
    const { visual } = capturedOutcome(createEdit("card--default"))

    const accessibility = {
      status: "checked",
      reused: false,
      strict: false,
      violations: [{ ...contrast, isNew: true }]
    } as const

    const run = createRun([createEdit("card--default", { outcome: { ...newOutcome, visual, accessibility } })])
    const { source, records, blobs } = await openRun(run)
    await blobs.write(approvedImage, new Uint8Array(24))
    const { key, baseline } = run.results[0]!
    await records.updateBaselines(run, [{ key, from: null, to: baseline }])
    const reasons = { [contrast.rule]: "Fix is planned" }
    await saveDecisions(records, run, [{ key, part: "violations", decision: "accepted", reasons }], run)

    expect(await source.loadRun("run-1")).toMatchObject({
      changes: [
        { issues: [{ id: contrast.rule, states: { default: "ignored" }, reasons: { default: "Fix is planned" } }] }
      ]
    })

    await source.submitReview("run-1", {
      verdicts: { "card--default": { default: "approved" } },
      acceptedIssues: {},
      note: ""
    })

    expect(await source.loadRun("run-1")).toMatchObject({
      outcome: "approved",
      changes: [{ issues: [{ reasons: { default: "Fix is planned" } }] }]
    })
    expect((await records.loadRun("run-1"))?.results).toMatchObject([{ ignoreReasons: reasons }])
  })

  it("refuses a decision about a mode that the run doesn’t have", async () => {
    const { source } = await openRun(createRun([createChange("card--new")]))

    await expect(
      source.submitReview("run-1", { verdicts: { "card--new": { tv: "approved" } }, acceptedIssues: {}, note: "" })
    ).rejects.toThrow("no story called card--new in the mode tv")
  })

  it("doesn’t approve a story whose new violations nobody accepted", async () => {
    const withViolation = createChange("card--new", {
      outcome: {
        status: "captured",
        content: null,
        visual: { status: "new", image: "new", previous: null },
        accessibility: { status: "checked", reused: false, strict: false, violations: [{ ...contrast, isNew: true }] }
      }
    })

    const { source } = await openRun(createRun([withViolation]))

    await expect(
      source.submitReview("run-1", { verdicts: { "card--new": { default: "approved" } }, acceptedIssues: {}, note: "" })
    ).rejects.toThrow(/new accessibility issue/)
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "review" })
  })

  it("doesn’t ask again about violations that someone accepted in the terminal", async () => {
    const accepted = createChange("card--new", {
      decisions: { image: null, violations: "accepted" },
      outcome: {
        ...newOutcome,
        accessibility: { status: "checked", reused: false, strict: false, violations: [{ ...contrast, isNew: true }] }
      }
    })

    const { source, readBaselines } = await openRun(createRun([accepted]))

    await source.submitReview("run-1", {
      verdicts: { "card--new": { default: "approved" } },
      acceptedIssues: {},
      note: ""
    })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "approved" })
    expect(await readBaselines()).toEqual({
      "card--new/default": { image: "new", violations: { "color-contrast": 2 } }
    })
  })
})

describe("opening a run from the cloud", () => {
  /** Counts the files that the review reads. Every second story has lost its approved picture. */
  async function countReads(changeCount: number, { isMeasured }: { isMeasured: boolean }) {
    const objects = memoryObjects()
    const blobs = imagesIn(objects)
    const picture = PNG.sync.write(new PNG({ width: 1280, height: 8 }))

    const results = Array.from({ length: changeCount }, (_value, index) =>
      createChange(`card--${index}`, {
        baseline: { image: `before-${index}`, violations: {} },
        outcome: {
          ...newOutcome,
          visual: {
            status: "changed",
            image: `after-${index}`,
            baseline: `before-${index}`,
            comparison: uncompared,
            unstable: false
          }
        }
      })
    )

    await Promise.all(
      results.flatMap((_result, index) => [
        blobs.write(`after-${index}`, picture),
        ...(index % 2 === 0 ? [blobs.write(`before-${index}`, picture)] : [])
      ])
    )

    const run = createRun(results)
    const runs = runsIn(objects)
    await runs.saveRun({ ...run, ...(isMeasured && (await measurePictures(results, pictureMeasurements(blobs)))) })
    const read = vi.spyOn(objects, "read")

    const source = openSource({
      project: "shop",
      projectDir: ".",
      configFile: null,
      blobs,
      records: { ...memoryRecords(), ...runs },
      readCheckout: async () => run,
      me: null,
      findStorybook: async () => ({ state: "ready", url: "/storybooks/run-1" })
    })

    const details = await source.loadRun(run.id)
    const shots = details?.changes.flatMap((change) => change.shots) ?? []

    expect(shots).toHaveLength(changeCount)
    expect(shots.filter(({ isBeforeMissing }) => isBeforeMissing)).toHaveLength(changeCount / 2)

    return read.mock.calls.length
  }

  it("reads as many files for a run with many changes as for a small one", async () => {
    const reads = await countReads(4, { isMeasured: true })

    expect(await countReads(400, { isMeasured: true })).toBe(reads)
  })

  it("reads each picture of an older run once", async () => {
    // Its own file, the page with its lines, and the one with its results.
    const theRunItself = 3
    // The preview has four changes. The list looks again for what it missed, because a picture can come back.
    const missingInPreview = 2

    expect(await countReads(40, { isMeasured: false })).toBe(theRunItself + 80 + missingInPreview)
  })
})

describe("a changed story whose approved picture is on another computer", () => {
  const approve = { verdicts: { "card--default": { default: "approved" } }, acceptedIssues: {}, note: "" } as const

  it("isn’t called new, and can’t be approved", async () => {
    const { source, readBaselines } = await openRun(createRun([createEdit("card--default")]))

    expect((await source.loadRun("run-1"))?.changes).toMatchObject([
      { status: "changed", shots: [{ before: null, isBeforeMissing: true, isUncompared: true }] }
    ])
    await expect(source.submitReview("run-1", approve)).rejects.toThrow(/approved picture isn’t on this computer/)
    expect(await readBaselines()).toEqual({})
    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "review" })
  })

  it("can’t be approved either when the picture went missing after the run measured it", async () => {
    const run = { ...createRun([createEdit("card--default")]), pictureSizes: { [approvedImage]: [640, 480] as const } }
    const { source, readBaselines } = await openRun(run)

    await expect(source.submitReview("run-1", approve)).rejects.toThrow(/approved picture isn’t on this computer/)
    expect(await readBaselines()).toEqual({})
  })

  it("can be approved once the picture is there", async () => {
    const run = createRun([createEdit("card--default")])
    const { source, records, blobs, readBaselines } = await openRun(run)
    const { key, baseline } = run.results[0]!
    await records.updateBaselines(run, [{ key, from: null, to: baseline }])
    await blobs.write(approvedImage, new Uint8Array(24))

    expect((await source.loadRun("run-1"))?.changes).toMatchObject([
      { shots: [{ before: { url: `/api/pictures/${approvedImage}` }, isBeforeMissing: false, isUncompared: false }] }
    ])
    await source.submitReview("run-1", approve)

    expect(await readBaselines()).toMatchObject({ [key]: { image: "new" } })
  })

  it("can be approved when the picture without its ignored elements is there, which is the one to compare", async () => {
    const without = "b".repeat(64)

    const baseline = {
      image: approvedImage,
      ignored: { areas: [[0, 0, 40, 16]], image: without },
      violations: {}
    } as const

    const run = createRun([createEdit("card--default", { baseline })])
    const { source, records, blobs, readBaselines } = await openRun(run)
    const key = "card--default/default"
    await records.updateBaselines(run, [{ key, from: null, to: baseline }])

    await expect(source.submitReview("run-1", approve)).rejects.toThrow(/approved picture isn’t on this computer/)

    await blobs.write(without, new Uint8Array(24))

    expect((await source.loadRun("run-1"))?.changes).toMatchObject([
      {
        shots: [
          {
            before: { url: `/api/pictures/${without}` },
            compared: { before: { url: `/api/pictures/${without}`, ignored: [[0, 0, 40, 16]] } },
            isBeforeMissing: false,
            isUncompared: false
          }
        ]
      }
    ])
    await source.submitReview("run-1", approve)

    expect(await readBaselines()).toEqual({ [key]: { image: "new", violations: {} } })
  })

  it("doesn’t hold up a review after someone accepted it by name in the terminal", async () => {
    const accepted = createEdit("card--default", { decisions: { image: "accepted", violations: null } })
    const { source } = await openRun(createRun([accepted, createChange("icon--new")]))

    await source.submitReview("run-1", {
      ...approve,
      verdicts: { "card--default": { default: "approved" }, "icon--new": { default: "rejected" } },
      note: "The icon is blurry"
    })

    expect(await source.loadRun("run-1")).toMatchObject({ outcome: "rejected", counts: { approved: 1, rejected: 1 } })
  })

  it("is different from a new story, and from one after a browser upgrade", async () => {
    const environment = { ...createRun([]).environment, id: "windows-old", browserVersion: "151" }

    const upgraded = createChange("card--default", {
      outcome: {
        ...newOutcome,
        visual: {
          status: "new",
          image: "new",
          previous: { environment, image: approvedImage, comparison: uncompared }
        }
      }
    })

    const { source, readBaselines } = await openRun(createRun([upgraded, createChange("icon--new")]))

    expect((await source.loadRun("run-1"))?.changes).toMatchObject([
      { status: "changed", shots: [{ isBeforeMissing: true, isUncompared: false }] },
      { status: "new", shots: [{ isBeforeMissing: false, isUncompared: false }] }
    ])
    await source.submitReview("run-1", {
      ...approve,
      verdicts: { "card--default": { default: "approved" }, "icon--new": { default: "approved" } }
    })

    expect(Object.keys(await readBaselines())).toEqual(["card--default/default", "icon--new/default"])
  })
})

describe("a run from a branch that isn’t checked out", () => {
  it.each(["approved", "rejected"] as const)(
    "saves nothing when a story is %s, and names the branch",
    async (verdict) => {
      const run = { ...createRun([createChange("card--new")]), branch: "feature/cards" }
      const { source, records, readBaselines } = await openRun(run, { branch: "main", commit: "abc" })

      await expect(
        source.submitReview("run-1", {
          verdicts: { "card--new": { default: verdict } },
          acceptedIssues: {},
          note: "Note"
        })
      ).rejects.toThrow(/Switch to feature\/cards/)

      expect(await readBaselines()).toEqual({})
      expect(await records.loadRun("run-1")).toEqual(run)
    }
  )
})

describe("what a saved run can’t do yet", () => {
  it("fails out loud instead of looking like it worked", async () => {
    const { source } = await openRun(createRun([createResult()]))

    await expect(source.listTeam()).rejects.toThrow(NotImplementedError)
    await expect(source.loadNewProjectOptions()).rejects.toThrow(NotImplementedError)
    await expect(source.loadEmailSettings()).rejects.toThrow(NotImplementedError)
    await expect(source.loadReviewSettings()).rejects.toThrow(NotImplementedError)
  })

  it("only looks up pictures by their hash", async () => {
    const { source } = await openRun(createRun([createResult()]))

    expect(await source.readPicture("../runs/run-1")).toBeNull()
    expect(await source.readPreview("../runs/run-1")).toBeNull()
  })
})

it("shows the settings that the project’s runs follow", async () => {
  const { source } = await openRun(createRun([]))
  expect(await source.loadChecks()).toEqual({
    settings: DEFAULT_CHECKS,
    repository: null,
    proposal: null,
    refusal: null
  })
  await expect(source.openChecksPullRequest(DEFAULT_CHECKS)).rejects.toThrow("isn’t available yet")
})

it("still shows the project as it is on main after 40 newer runs of pull requests", async () => {
  const button = createResult({
    key: "button--primary/default",
    storyId: "button--primary",
    title: "Actions/Button",
    outcome: {
      ...newOutcome,
      visual: { status: "unchanged", image: "new", unstable: false },
      accessibility: { status: "checked", reused: false, strict: false, violations: [{ ...contrast, isNew: false }] }
    }
  })

  const main = { ...createRun([button]), id: "2026-06-01", branch: "main", startedAt: "2026-06-01T10:00:00.000Z" }
  const { source, records, blobs } = await openRun(main, undefined, 30)
  await blobs.write("new", new Uint8Array(24))

  for (let index = 10; index < 50; index += 1) {
    await records.saveRun({
      ...createRun([createChange("card--default")]),
      id: `2026-07-01-${index}`,
      branch: `feature-${index}`,
      startedAt: `2026-07-01T10:${index}:00.000Z`
    })
  }

  const { projects, stories } = await source.loadSearchable()

  expect((await source.listRuns()).map(({ isOnMain }) => isOnMain)).toEqual(Array.from({ length: 30 }, () => false))
  expect((await source.listComponents()).map(({ id }) => id)).toEqual(["button"])
  expect(await source.loadComponent("button")).toMatchObject({ issueCount: 1 })
  expect((await source.loadAccessibility()).problems).toMatchObject([{ id: "color-contrast" }])
  expect(stories[0]).toMatchObject({ id: "button--primary", openChange: null })
  expect(projects).toMatchObject([{ project: { storyCount: 1 } }])
  expect(await source.loadProject()).toMatchObject({ storyCount: 1, componentCount: 1, modes: [{ picture: {} }] })
})
