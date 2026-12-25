import { readdir, rm } from "node:fs/promises"
import { expect, it } from "vite-plus/test"
import type { RunRecord } from "../contracts/runRecord.ts"
import { createProject, outcomeOf } from "../fixtures/fakeProject.ts"
import { createFakeViteStorybook } from "../fixtures/fakeStorybook.ts"
import { saveDecisions, saveFlakyMark } from "./decisions.ts"
import { summarizeRun } from "./gate.ts"

/** Shows each page once, in the given order, however many captures a run takes. */
const showInTurn = (...pages: string[]) => `
  const turn = Number(window.name)
  window.name = String(turn + 1)
  root.innerHTML = ${JSON.stringify(pages)}[turn]`

const show = (page: string) => `root.innerHTML = ${JSON.stringify(page)}`

/** An office with the time it was updated at, on a line of its own. */
const office = (time: string, { mark = "data-refracto-ignore", title = "Seattle" } = {}) =>
  `<p>Updated at <b ${mark}>${time}</b></p><h1>${title}</h1>`

const TOO_MANY = "<h1>Captured too often</h1>"
const NOT_MARKED = { mark: "" }
const key = "office/default"

function officeOf(run: RunRecord) {
  const outcome = outcomeOf(run, key)

  if (outcome?.status !== "captured") {
    throw new Error("The story wasn't captured.")
  }

  return outcome
}

/** Finds how much of a changed story differs, and where. */
function differenceOf(run: RunRecord) {
  const { visual } = officeOf(run)

  if (visual.status !== "changed" || visual.comparison.status !== "different") {
    throw new Error("The story should have changed.")
  }

  const { differentPixels, totalPixels, areas } = visual.comparison

  return { differentPixels, totalPixels, areas }
}

/** Creates a project where a story with this page is approved. */
async function approve(page: string) {
  const project = await createProject()
  const run = await project.run({ office: show(page) })
  await project.acceptEverything(run)

  return { project, approved: officeOf(run) }
}

it("passes with one capture when only a marked element changed", async () => {
  const { project, approved } = await approve(office("9:41 AM"))
  const run = await project.run({ office: showInTurn(office("11:08:27 AM"), TOO_MANY) })

  expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 0, toReview: [] })
  // The approved image stays, and so do the places that were ignored on it.
  expect(officeOf(run)).toMatchObject({
    visual: { status: "unchanged", image: approved.visual.image },
    ignored: approved.ignored
  })
  expect(approved.ignored?.areas).toHaveLength(1)
})

it("reports what a marked element pushed aside, and only that", async () => {
  const { project } = await approve(office("9:41 AM"))
  const run = await project.run({ office: show(office("9:41 AM<br>tomorrow")) })
  const { ignored, visual } = officeOf(run)
  const lowestIgnored = Math.max(...ignored!.areas.map(([, top, , height]) => top + height))

  expect(visual.unstable).toBe(false)
  expect(differenceOf(run).areas.every(([, top]) => top >= lowestIgnored)).toBe(true)
})

it("finds a change beside a marked element that changed too", async () => {
  const { project } = await approve(office("9:41 AM"))
  const marked = await project.run({ office: show(office("9:14 PM", { title: "Tacoma" })) })
  const { project: other } = await approve(office("9:41 AM", NOT_MARKED))
  const plain = await other.run({ office: show(office("9:41 AM", { ...NOT_MARKED, title: "Tacoma" })) })

  // The clock adds nothing to what the same change gives without it.
  expect(differenceOf(marked)).toEqual(differenceOf(plain))
})

it("doesn't call a new story unstable when only a marked element differs between its captures", async () => {
  const project = await createProject()
  const run = await project.run({ office: showInTurn(office("9:41 AM"), office("11:08:27 AM")) })

  expect(officeOf(run).visual).toMatchObject({ status: "new", unstable: false })
})

it("still calls a story unstable when something else differs", async () => {
  const project = await createProject()
  const run = await project.run({ office: showInTurn(office("9:41 AM"), office("9:42 AM", { title: "Tacoma" })) })

  expect(officeOf(run).visual).toMatchObject({ status: "new", unstable: true })
})

it("compares with an image from before anything was marked", async () => {
  const { project, approved } = await approve(office("9:41 AM", NOT_MARKED))
  const run = await project.run({ office: showInTurn(office("9:14 AM"), TOO_MANY) })

  expect(approved).not.toHaveProperty("ignored")
  expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 0 })
  expect(officeOf(run).ignored?.areas).toHaveLength(1)
})

it("counts an element again once nothing marks it", async () => {
  const { project } = await approve(office("9:41 AM"))
  const run = await project.run({ office: show(office("9:14 AM", NOT_MARKED)) })

  expect(officeOf(run)).toMatchObject({ visual: { status: "changed", comparison: { status: "different" } } })
  expect(officeOf(run)).not.toHaveProperty("ignored")
})

it("passes in a fresh clone, where nobody can draw the approved image again", async () => {
  const { project, approved } = await approve(office("9:41 AM"))
  await rm(project.imagesDir, { recursive: true })
  const run = await project.run({ office: showInTurn(office("9:14 AM"), TOO_MANY) })
  const images = (await readdir(project.imagesDir, { recursive: true })).join(" ")

  expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1 })
  // Only the image without the marked element comes back. The next change is compared with it.
  expect(images).toContain(approved.ignored!.image)
  expect(images).not.toContain(approved.visual.image)

  const edited = await project.run({ office: show(office("9:15 AM", { title: "Tacoma" })) })

  expect(officeOf(edited).visual).toMatchObject({ status: "changed", comparison: { status: "different" } })
})

it.each([
  ["below its window", 2],
  ["further", 30]
])("passes in a fresh clone when a marked element makes the page reach %s", async (_name, lines) => {
  const log = (count: number) => `<h1>Seattle</h1><div data-refracto-ignore>${"<p>Synced</p>".repeat(count)}</div>`
  const { project, approved } = await approve(log(lines))
  await rm(project.imagesDir, { recursive: true })
  const run = await project.run({ office: showInTurn(log(60), TOO_MANY) })

  expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 0 })
  expect(officeOf(run).ignored?.image).toBe(approved.ignored?.image)

  const edited = await project.run({ office: show(log(60).replace("Seattle", "Tacoma")) })

  expect(officeOf(edited).visual).toMatchObject({ status: "changed", comparison: { status: "different" } })
})

it.each([
  ["marks something", "data-refracto-ignore"],
  ["marks nothing", ""]
])("still counts a taller page when something else made it taller, in a story that %s", async (_name, mark) => {
  // The window is 300 pixels high.
  const page = (space: number) =>
    `<div style="height: ${space}px"></div><div ${mark}>${"<p>Synced</p>".repeat(30)}</div>`

  const { project } = await approve(page(400))
  const known = await project.run({ office: show(page(450)) })
  await rm(project.imagesDir, { recursive: true })
  const cloned = await project.run({ office: show(page(450)) })

  expect(officeOf(known).visual).toMatchObject({
    status: "changed",
    unstable: false,
    comparison: { sizeChanged: true }
  })
  expect(officeOf(cloned).visual).toMatchObject({ status: "changed", unstable: false })
})

it("recognizes a story after a browser upgrade, whatever its marked elements show", async () => {
  const project = await createProject()
  const run = await project.run({ office: show(office("9:41 AM")) })
  await project.acceptEverything({ ...run, environment: { ...run.environment, id: "older" } })
  const upgraded = await project.run({ office: showInTurn(office("9:14 AM"), TOO_MANY) })

  expect(officeOf(upgraded).visual).toMatchObject({
    status: "new",
    unstable: false,
    previous: { environment: { id: "older" }, ignored: officeOf(run).ignored, comparison: { status: "same" } }
  })
})

it("still checks a marked element for accessibility, and saves the picture with it", async () => {
  const gray = (mark: string) => show(`<p ${mark} style="color: #bbb">Last sync</p>`)
  const project = await createProject()
  const run = await project.run({ marked: gray("data-refracto-ignore"), plain: gray("") })
  const [marked, plain] = ["marked/default", "plain/default"].map((name) => outcomeOf(run, name))

  expect(marked).toMatchObject({ accessibility: { status: "checked", violations: [{ rule: "color-contrast" }] } })
  expect(plain).toMatchObject({ visual: { image: marked?.status === "captured" ? marked.visual.image : "" } })
})

it("still leaves out a marked element after someone marked its story as flaky, and approved it again", async () => {
  const { project } = await approve(office("9:41 AM"))
  const tacoma = (time: string) => office(time, { title: "Tacoma" })

  const mark = (run: RunRecord, isFlaky: boolean) =>
    saveFlakyMark(project.records, run, { storyIds: ["office"], isFlaky }, run)

  await mark(await project.run({ office: show(office("9:42 AM")) }), true)

  const changed = await project.run({ office: show(tacoma("9:43 AM")) })
  expect(summarizeRun(changed)).toMatchObject({ passed: true, flaky: 1, unchanged: 0 })
  await saveDecisions(project.records, changed, [{ key, part: "image", decision: "accepted" }], changed)

  // One capture is enough, so the approved look still has its image without the clock.
  const later = await project.run({ office: showInTurn(tacoma("11:08 AM"), TOO_MANY) })
  expect(officeOf(later).visual).toMatchObject({ status: "unchanged", unstable: false })
  expect(later.results[0]).toMatchObject({
    isFlaky: true,
    baseline: { flaky: true, ignored: officeOf(changed).ignored }
  })

  await mark(later, false)
  const last = await project.run({ office: showInTurn(tacoma("11:09 AM"), TOO_MANY) })
  expect(summarizeRun(last)).toMatchObject({ passed: true, flaky: 0, unchanged: 1, unstable: 0 })
})

it("takes over what a story ignores when nothing that it loads changed", async () => {
  const project = await createProject()
  const build = await createFakeViteStorybook({ office: show(office("9:41 AM")), other: show("<h1>Other</h1>") })
  const { run, captures } = await project.runInFull(build)
  await project.acceptEverything(run)
  const later = await project.run(build, { onlyChangedSince: captures })

  expect(summarizeRun(later)).toMatchObject({ passed: true, notCaptured: 2 })
  expect(officeOf(later).ignored).toEqual(officeOf(run).ignored)
  expect(outcomeOf(later, "other/default")).not.toHaveProperty("ignored")
})
