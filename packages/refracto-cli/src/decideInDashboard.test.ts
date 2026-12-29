import { imagesIn } from "@better-apps/refracto/adapters/objectStorage"
import type { RunRecord, StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { writeBlob } from "@better-apps/refracto/engine/blobs"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { contrast, createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { hashBytes } from "@better-apps/refracto/hash"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import { PNG } from "pngjs"
import { expect, it } from "vite-plus/test"
import { approveThere, ignoreThere, markFlakyThere, rejectThere, takeBackThere } from "./decideInDashboard.ts"
import { prepareProject } from "./fixtures/dashboard.ts"

const draw = (width: number) => PNG.sync.write(new PNG({ width, height: 20 }))
const [old, changed] = [draw(40), draw(60)]
const reason = "The brand needs this color"

function createChange(storyId: string, mode = "light", violations: readonly Violation[] = []): StoryResult {
  return createResult({
    key: `${storyId}/${mode}`,
    storyId,
    mode,
    baseline: { image: hashBytes(old), violations: {} },
    outcome: {
      status: "captured",
      content: null,
      visual: {
        status: "changed",
        image: hashBytes(changed),
        baseline: hashBytes(old),
        comparison: { status: "unavailable" },
        unstable: false
      },
      accessibility: {
        status: "checked",
        reused: false,
        strict: false,
        violations: violations.map((violation) => ({ ...violation, isNew: true }))
      }
    }
  })
}

const failure = createResult({
  key: "dialog--open/light",
  storyId: "dialog--open",
  mode: "light",
  outcome: { status: "failed", reason: "play", message: "The dialog didn’t open.", image: null, content: null }
})

const buttons: RunRecord = {
  ...createRun([
    createChange("button--primary", "light"),
    createChange("button--primary", "dark"),
    createChange("input--error", "light", [contrast, { ...contrast, rule: "label" }]),
    createResult({ key: "card--default/light", storyId: "card--default", mode: "light" })
  ]),
  id: "2026-03-02T10-00-00-5123-1Z",
  startedAt: "2026-03-02T10:00:00Z",
  branch: "buttons",
  title: "New buttons",
  pullRequest: { number: 142, url: "https://github.com/contoso/shop/pull/142", title: "New buttons" }
}

const here = { run: buttons.id }

/** Opens a dashboard with the server's own code behind it, so that both sides have to agree. */
async function prepare(...runs: readonly RunRecord[]) {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const records = memoryRecords()
  const blobs = imagesIn(memoryObjects())
  await Promise.all([old, changed].map((picture) => writeBlob(blobs, picture)))
  const [first = buttons] = runs

  await records.updateBaselines(
    first,
    first.results.map(({ key, baseline }) => ({ key, from: null, to: baseline }))
  )

  for (const run of runs.length === 0 ? [buttons] : runs) {
    await records.saveRun(run)
  }

  dashboard.source = createLocalSource({
    project: "shop",
    projectDir: ".",
    configFile: null,
    blobs,
    records,
    readCheckout: async ({ branch, commit }) => ({ branch, commit }),
    me: { name: "Alex Kim", email: "alex@contoso.com" },
    findStorybook: async () => ({ state: "missing" })
  })

  return {
    dashboard,
    keys,
    loadRun: async () => (await records.loadRun(first.id))!,
    loadBaselines: async () => (await records.loadBaselines(first))?.entries ?? {},
    listChanges: () => dashboard.requests.filter((name) => /^(POST|PUT) \/projects/.test(name)),
    read: async (command: () => Promise<void>) => {
      clearOutput()
      await command()

      return readOutput()
    }
  }
}

it("approves every mode of a story, and says what is left", async () => {
  const { keys, read, loadBaselines } = await prepare()

  const text = await read(() => approveThere(["button--primary"], here, keys))
  expect(text).toContain("Approved 2 pictures")
  expect(text).toMatch(/button--primary +light, dark/)
  expect(text).toContain("1 story left to review.")
  expect(text).toContain(`refracto show input--error --run ${buttons.id}`)

  expect(await loadBaselines()).toMatchObject({
    "button--primary/light": { image: hashBytes(changed) },
    "button--primary/dark": { image: hashBytes(changed) },
    "input--error/light": { image: hashBytes(old) }
  })
})

it("approves one mode, and takes the number of a pull request", async () => {
  const { keys, read, loadBaselines } = await prepare()

  expect(
    JSON.parse(await read(() => approveThere(["button--primary/dark"], { run: "142", json: true }, keys)))
  ).toMatchObject({
    approved: ["button--primary/dark"],
    skipped: [],
    run: { id: buttons.id, state: "review", pullRequest: { number: 142 } },
    left: 2,
    approvalsWait: false
  })
  expect(await loadBaselines()).toMatchObject({ "button--primary/light": { image: hashBytes(old) } })
})

it("sends nothing when there is nothing to change", async () => {
  const { keys, read, listChanges } = await prepare()

  expect(await read(() => approveThere(["card--default"], here, keys))).toContain("Nothing to approve")
  expect(listChanges()).toEqual([])

  await approveThere(["button--primary"], here, keys)
  expect(await read(() => approveThere(["button--primary"], here, keys))).toContain("Approved 2 pictures")
  expect(listChanges()).toHaveLength(1)
})

it("needs a reason for each issue before someone can approve the story", async () => {
  const { keys, read, loadRun, listChanges } = await prepare()

  await expect(approveThere(["input--error"], here, keys)).rejects.toMatchObject({
    code: "decisionRefused",
    next: `refracto accessibility input--error --run ${buttons.id}`
  })
  await expect(ignoreThere(["input--error"], here, keys)).rejects.toMatchObject({ code: "reasonNeeded" })
  await expect(ignoreThere(["input--error"], { ...here, reason, rule: "label" }, keys)).rejects.toMatchObject({
    code: "invalidOption",
    message: expect.stringContaining("also has a new issue with the rule color-contrast")
  })
  await expect(ignoreThere(["input--error"], { ...here, reason, rule: "region" }, keys)).rejects.toMatchObject({
    message: "There is no new issue with the rule region."
  })
  expect(listChanges()).toEqual([])

  const text = await read(() => ignoreThere(["input--error"], { ...here, reason, rule: "label, color-contrast" }, keys))
  expect(text).toContain("Ignored 2 issues in 1 story")
  expect(text).toContain("2 stories left to review.")

  await approveThere(["input--error", "button--primary"], here, keys)
  const { results } = await loadRun()
  expect(results[2]).toMatchObject({
    decisions: { image: "accepted", violations: "accepted" },
    ignoreReasons: { "color-contrast": reason, label: reason }
  })
})

it("rejects a story with a note, and holds back what was approved", async () => {
  const { keys, read, loadRun, loadBaselines } = await prepare()

  const text = await read(() => rejectThere(["input--error"], { ...here, note: "The border is gone" }, keys))
  expect(text).toContain("Rejected 1 picture")
  expect(await loadRun()).toMatchObject({ review: { note: "The border is gone" } })

  expect(JSON.parse(await read(() => approveThere(["button--primary"], { ...here, json: true }, keys)))).toMatchObject({
    run: { state: "rejected" },
    left: 0,
    approvalsWait: true
  })

  // The author still has to see why.
  expect(await loadRun()).toMatchObject({ review: { note: "The border is gone" } })
  expect(await loadBaselines()).toMatchObject({ "button--primary/light": { image: hashBytes(old) } })
})

it("rejects again what someone took back, and sends nothing when all of it is rejected", async () => {
  const { keys, read, loadRun, listChanges } = await prepare()
  const reject = async () => read(() => rejectThere(["input--error"], here, keys))

  const loadDecisions = async () =>
    (await loadRun()).results.find(({ storyId }) => storyId === "input--error")?.decisions

  const rejected = { image: "rejected", violations: "rejected" }

  await reject()
  await reject()
  expect(listChanges()).toHaveLength(1)

  await ignoreThere(["input--error"], { ...here, reason }, keys)
  expect(await loadDecisions()).toMatchObject({ image: "rejected", violations: "accepted" })
  await reject()
  expect(await loadDecisions()).toMatchObject(rejected)

  await markFlakyThere(["input--error"], here, keys)
  await markFlakyThere(["input--error"], { ...here, off: true }, keys)
  expect(await loadDecisions()).toMatchObject({ image: null, violations: "rejected" })
  await reject()
  expect(await loadDecisions()).toMatchObject(rejected)
})

it("marks a story as flaky, and takes the mark off", async () => {
  const { keys, read, loadRun, listChanges } = await prepare()

  expect(await read(() => markFlakyThere(["button--primary"], here, keys))).toContain("Marked 1 story as flaky")
  expect((await loadRun()).results.map(({ isFlaky = false }) => isFlaky)).toEqual([true, true, false, false])

  // Nobody has to decide on it anymore.
  expect(await read(() => approveThere(["button--primary"], here, keys))).toContain("Nothing to approve")

  await markFlakyThere(["button--primary"], here, keys)
  expect(listChanges()).toHaveLength(1)

  await markFlakyThere(["button--primary"], { ...here, off: true }, keys)
  expect((await loadRun()).results.some(({ isFlaky = false }) => isFlaky)).toBe(false)

  await expect(markFlakyThere(["button--primary/dark"], here, keys)).rejects.toMatchObject({
    code: "invalidOption",
    message: "This is always about every mode of a story. Use button--primary."
  })
})

it("saves nothing when one of the names is wrong, or when a story failed", async () => {
  const { keys, listChanges } = await prepare({ ...buttons, results: [...buttons.results, failure] })

  await expect(approveThere(["button--primary", "buton--primary"], here, keys)).rejects.toMatchObject({
    code: "storyNotFound"
  })
  await expect(approveThere(["button--primary", "dialog--open"], here, keys)).rejects.toMatchObject({
    code: "decisionRefused",
    message: "dialog--open/light failed, so nobody can approve it."
  })
  expect(listChanges()).toEqual([])
})

it("says that approvals wait for a story that fails", async () => {
  const { keys, read } = await prepare({ ...buttons, results: [buttons.results[0]!, failure] })

  expect(await read(() => approveThere(["button--primary"], here, keys))).toContain("Approvals only count once")
})

it("needs the names and the run", async () => {
  const { dashboard, keys } = await prepare()

  await expect(approveThere([], { ...here, all: true }, keys)).rejects.toMatchObject({ code: "namesNeeded" })
  await expect(rejectThere([], here, keys)).rejects.toMatchObject({ code: "namesNeeded" })
  await expect(approveThere(["button--primary"], { project: "Shop" }, keys)).rejects.toMatchObject({
    code: "invalidOption",
    next: "refracto runs --project Shop"
  })
  expect(dashboard.requests).toEqual([])
})

it("refuses a run that is over, and names the one that replaced it", async () => {
  const newer = { ...buttons, id: "2026-03-02T11-00-00-5124-1Z", startedAt: "2026-03-02T11:00:00Z" }
  const replaced = await prepare(buttons, newer)

  await expect(approveThere(["button--primary"], here, replaced.keys)).rejects.toMatchObject({
    code: "runReplaced",
    next: `refracto status --run ${newer.id}`
  })

  const closed = await prepare({ ...buttons, isClosed: true })
  await expect(markFlakyThere(["button--primary"], here, closed.keys)).rejects.toMatchObject({ code: "runClosed" })
  expect([...replaced.listChanges(), ...closed.listChanges()]).toEqual([])
})

it.each([
  { status: 409, code: "runReplaced", next: "refracto runs" },
  { status: 409, code: "runClosed", next: null },
  { status: 422, code: "decisionRefused", next: null },
  { status: 403, code: "notConnected", next: "refracto connect" },
  { status: 403, code: "connectionExpired", next: "refracto connect" },
  { status: 403, code: "cannotPush", next: null }
])("passes on why the dashboard refuses: $code", async ({ status, code, next }) => {
  const { dashboard, keys } = await prepare()
  dashboard.answers.set(`/projects/shop/api/runs/${buttons.id}/review`, { status, body: { message: "No.", code } })

  await expect(approveThere(["button--primary"], here, keys)).rejects.toMatchObject({ message: "No.", code, next })
})

it("takes a whole review back, and says what waits again", async () => {
  const { keys, read, loadBaselines, loadRun } = await prepare()
  await approveThere(["button--primary/light"], here, keys)
  await rejectThere(["input--error"], { ...here, note: "Too red" }, keys)
  await approveThere(["button--primary/dark"], here, keys)

  const text = await read(() => takeBackThere(here, keys))
  expect(text).toContain("Took your review back")
  expect(text).toMatch(/button--primary +light, dark/)
  expect(text).toContain("2 stories left to review.")

  expect(await loadRun()).toMatchObject({ review: null })
  expect(await loadBaselines()).toMatchObject({
    "button--primary/light": { image: hashBytes(old) },
    "button--primary/dark": { image: hashBytes(old) }
  })
})

it("tells a script what was taken back, and why it can’t be", async () => {
  const { keys, read } = await prepare()
  await approveThere(["button--primary/dark"], here, keys)

  expect(JSON.parse(await read(() => takeBackThere({ ...here, json: true }, keys)))).toMatchObject({
    takenBack: ["button--primary/dark"],
    run: { id: buttons.id, state: "review" },
    left: 2
  })

  await expect(takeBackThere(here, keys)).rejects.toMatchObject({
    code: "decisionRefused",
    message: "This run has no review that you can take back."
  })
})
