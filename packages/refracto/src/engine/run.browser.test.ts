import { readdir, readFile, rm } from "node:fs/promises"
import { createServer, type RequestListener } from "node:http"
import path from "node:path"
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { DEFAULT_CHECKS } from "../checks.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { StabilizerSettings } from "../contracts/stabilizer.ts"
import { BOX_FONT } from "../fixtures/boxFont.ts"
import { createProject, outcomeOf } from "../fixtures/fakeProject.ts"
import { createFakeStorybook, createFakeViteStorybook } from "../fixtures/fakeStorybook.ts"
import { joinInMemory } from "../fixtures/parts.ts"
import { saveFlakyMark } from "./decisions.ts"
import { summarizeRun } from "./gate.ts"
import type { RunPlan } from "./run.ts"
import type { SavedCaptures } from "./storySelection.ts"

/**
 * A story that looks different from one capture to the next, in the given order. The window's name is the only thing that
 * Refracto doesn't clear between two captures by the same worker.
 */
const showInTurn = (...looks: string[]) => `
  const turn = Number(window.name)
  window.name = String(turn + 1)
  root.innerHTML = "<h1>" + ${JSON.stringify(looks)}[turn] + "</h1>"`

async function startHost(answer: RequestListener) {
  const host = createServer(answer)
  await new Promise<void>((resolve) => {
    host.listen(0, "127.0.0.1", resolve)
  })
  onTestFinished(() => void host.close())

  const address = host.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  return `http://127.0.0.1:${address.port}`
}

function imageOf(run: RunRecord, key: string): string | null {
  const outcome = outcomeOf(run, key)

  return outcome?.status === "captured" ? outcome.visual.image : null
}

describe("comparing with baselines", () => {
  it("captures only the named stories, says so in the run, and leaves nothing for later runs to start from", async () => {
    const project = await createProject()
    const heading = (text: string) => `root.innerHTML = "<h1>${text}</h1>"`
    await project.acceptEverything(await project.run({ button: heading("Button"), deleted: heading("Deleted") }))
    let kept: unknown

    const run = await project.run(
      { button: heading("Button"), card: heading("Card") },
      { onlyStories: ["button"], onFinish: async (_run, captures) => void (kept = captures) }
    )

    expect(run.results.map(({ key }) => key)).toEqual(["button/default"])
    expect(run.onlyStories).toEqual(["button"])
    expect((await project.records.loadRun())?.onlyStories).toEqual(["button"])
    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, removed: 0 })
    expect(kept).toBeNull()
  })

  it("passes an unchanged second run, then reports what changed, appeared, and went away", async () => {
    const project = await createProject()

    const stories = {
      same: `root.innerHTML = "<h1>Same</h1>"`,
      edited: `root.innerHTML = "<h1>Before</h1>"`,
      deleted: `root.innerHTML = "<h1>Deleted</h1>"`
    }

    const first = await project.run(stories)

    expect(summarizeRun(first)).toMatchObject({ passed: false, new: 3 })

    await project.acceptEverything(first)

    expect(summarizeRun(await project.run(stories))).toMatchObject({ passed: true, unchanged: 3, unstable: 0 })

    const third = await project.run({
      same: stories.same,
      edited: `root.innerHTML = "<h1>After</h1>"`,
      added: `root.innerHTML = "<h1>Added</h1>"`
    })

    expect(summarizeRun(third)).toMatchObject({ passed: false, unchanged: 1, changed: 1, new: 1, removed: 1 })
    expect(outcomeOf(third, "edited/default")).toMatchObject({
      visual: { status: "changed", unstable: false, comparison: { status: "different", sizeChanged: false } }
    })
  })

  it("captures every mode with its own viewport, color scheme, and globals", async () => {
    const project = await createProject()

    const run = await project.run(
      {
        story: `
          const dark = matchMedia("(prefers-color-scheme: dark)").matches
          const globals = new URLSearchParams(location.search).get("globals")
          if (innerWidth === 500 && (!dark || !globals.includes("theme:night"))) emit("storyErrored", { title: globals, description: "" })
          root.innerHTML = "<h1>" + innerWidth + "</h1>"`
      },
      {
        modes: {
          light: { viewport: { width: 400, height: 300 } },
          night: { viewport: { width: 500, height: 300 }, colorScheme: "dark", globals: { theme: "night" } }
        }
      }
    )

    expect(run.results.map(({ key, outcome }) => [key, outcome.status])).toEqual([
      ["story/light", "captured"],
      ["story/night", "captured"]
    ])
  })

  it("passes a change that is too small for the project’s settings, and keeps comparing with the approved picture", async () => {
    const project = await createProject()
    const checks = { ...DEFAULT_CHECKS, ignoreBelowPercent: 1 }

    const draw = (width: number) => ({
      bar: `root.innerHTML = '<div style="width:${width}px;height:20px;background:#000"></div>'`
    })

    const first = await project.run(draw(100))
    await project.acceptEverything(first)

    const small = await project.run(draw(102), { checks })
    expect(summarizeRun(small)).toMatchObject({ passed: true, unchanged: 1 })
    expect(imageOf(small, "bar/default")).toBe(imageOf(first, "bar/default"))

    // Only the settings let it pass, so it comes back without them.
    expect(summarizeRun(await project.run(draw(102)))).toMatchObject({ passed: false, changed: 1 })
    expect(summarizeRun(await project.run(draw(300), { checks }))).toMatchObject({ passed: false, changed: 1 })
  })

  it("passes when only a flaky story changed or failed, until someone takes the mark away", async () => {
    const project = await createProject()
    const first = await project.run({ clock: `root.innerHTML = "<h1>9:41</h1>"` })
    await project.acceptEverything(first)
    expect(first.results[0]).not.toHaveProperty("isFlaky")

    const mark = (run: RunRecord, isFlaky: boolean) =>
      saveFlakyMark(project.records, run, { storyIds: ["clock"], isFlaky }, run)

    const later = { clock: `root.innerHTML = "<h1>9:42</h1>"` }
    await mark(first, true)
    const second = await project.run(later)

    expect(summarizeRun(second)).toMatchObject({ passed: true, flaky: 1, changed: 0 })
    expect(outcomeOf(second, "clock/default")).toMatchObject({ visual: { status: "changed" } })

    const broken = await project.run({ clock: `emit("storyThrewException", new Error("No clock"))` })

    expect(summarizeRun(broken)).toMatchObject({ passed: true, flaky: 1, failed: 0 })

    await mark(second, false)

    expect(summarizeRun(await project.run(later))).toMatchObject({ passed: false, flaky: 0, changed: 1 })
  })

  it("tells an unstable story apart from a changed one", async () => {
    const project = await createProject()

    const noise = `
      root.innerHTML = "<h1>" + performance.timeOrigin + "</h1>"`

    await project.acceptEverything(await project.run({ noise }))
    const run = await project.run({ noise })

    expect(outcomeOf(run, "noise/default")).toMatchObject({ visual: { status: "changed", unstable: true } })
  })

  it("passes when only the second capture is close enough to the approved image, even if both captures agree", async () => {
    const project = await createProject()
    const drawGray = (gray: number) => `<div style='height: 100px; background: rgb(${gray}, ${gray}, ${gray})'></div>`

    await project.acceptEverything(await project.run({ noise: showInTurn(drawGray(250), drawGray(250)) }))

    const fails = await project.run({ noise: showInTurn(drawGray(247), drawGray(247)) })
    const passes = await project.run({ noise: showInTurn(drawGray(247), drawGray(249)) })

    expect(outcomeOf(fails, "noise/default")).toMatchObject({ visual: { status: "changed", unstable: false } })
    expect(outcomeOf(passes, "noise/default")).toMatchObject({ visual: { status: "unchanged", unstable: true } })
  })

  it("marks a new story as unstable when two captures of it disagree", async () => {
    const project = await createProject()
    const flickers = await project.run({ input: showInTurn("No focus ring", "Focus ring") })
    const repeats = await project.run({ input: showInTurn("Focus ring", "Focus ring") })

    expect(outcomeOf(flickers, "input/default")).toMatchObject({ visual: { status: "new", unstable: true } })
    expect(summarizeRun(flickers)).toMatchObject({ passed: false, new: 1, unstable: 1 })
    expect(outcomeOf(repeats, "input/default")).toMatchObject({ visual: { status: "new", unstable: false } })
  })

  it("keeps what a story shows late, and reports when that changes", async () => {
    const project = await createProject()

    // The first capture always comes too early, however slow this computer is.
    const opensLate = (list: string) => ({
      search: `
        const turn = Number(window.name)
        window.name = String(turn + 1)
        root.innerHTML = "<h1>Search</h1>"
        setTimeout(() => root.insertAdjacentHTML("beforeend", ${JSON.stringify(list)}), turn === 0 ? 60_000 : 300)`
    })

    const pale = (text: string) => `<p style="color: #ccc">${text}</p>`
    const first = await project.run(opensLate(pale("Ada")))

    expect(outcomeOf(first, "search/default")).toMatchObject({
      visual: { status: "new", unstable: true },
      accessibility: { violations: [{ rule: "color-contrast", isNew: true }] }
    })

    await project.acceptEverything(first)

    expect(summarizeRun(await project.run(opensLate(pale("Ada"))))).toMatchObject({
      passed: true,
      unchanged: 1,
      unstable: 1
    })
    expect(outcomeOf(await project.run(opensLate(pale("Ada") + pale("Ben"))), "search/default")).toMatchObject({
      visual: { status: "changed", comparison: { status: "different" } },
      accessibility: { violations: [{ rule: "color-contrast", isNew: true }] }
    })
  })

  it("captures a new story once when it looks the same as in the previous environment", async () => {
    const project = await createProject()
    const run = await project.run({ input: showInTurn("Same", "Same") })
    await project.acceptEverything({ ...run, environment: { ...run.environment, id: "older" } })
    const upgraded = await project.run({ input: showInTurn("Same", "Never captured") })

    expect(outcomeOf(upgraded, "input/default")).toMatchObject({
      visual: { status: "new", unstable: false, previous: { comparison: { status: "same" } } }
    })
  })

  it("remembers that a story which fails now was approved in the previous environment", async () => {
    const project = await createProject()
    const run = await project.run({ input: `root.textContent = "Fine"` })
    await project.acceptEverything({ ...run, environment: { ...run.environment, id: "older" } })
    const fails = `emit("storyThrewException", new Error("Cannot read price"))`
    const upgraded = await project.run({ input: fails, added: fails })

    expect(outcomeOf(upgraded, "input/default")).toMatchObject({ status: "failed", hasEarlierBaseline: true })
    expect(outcomeOf(upgraded, "added/default")).not.toHaveProperty("hasEarlierBaseline")
  })

  it("remembers an unstable story until someone approves a new image", async () => {
    const project = await createProject()
    await project.acceptEverything(await project.run({ input: showInTurn("No focus ring", "No focus ring") }))
    const matched = await project.run({ input: showInTurn("Focus ring", "No focus ring") })

    expect(outcomeOf(matched, "input/default")).toMatchObject({ visual: { status: "unchanged", unstable: true } })

    const agreed = await project.run({ input: showInTurn("Focus ring", "Focus ring") })

    expect(summarizeRun(agreed)).toMatchObject({ passed: false, changed: 1, unstable: 1 })
    expect(outcomeOf(agreed, "input/default")).toMatchObject({
      visual: { status: "changed", unstable: true, unstableInRun: matched.id }
    })

    await project.acceptEverything(agreed)
    const edited = await project.run({ input: showInTurn("Edited", "Edited") })

    expect(outcomeOf(edited, "input/default")).toMatchObject({ visual: { status: "changed", unstable: false } })
  })

  it("saves no other image for an unchanged story", async () => {
    const project = await createProject()
    const stories = { same: `root.innerHTML = "<h1>Same</h1>"` }
    await project.acceptEverything(await project.run(stories))
    const before = await readdir(project.imagesDir, { recursive: true })
    await project.run(stories)

    expect(await readdir(project.imagesDir, { recursive: true })).toEqual(before)
  })

  it("saves a small copy of a wide image, and none of a narrow one", async () => {
    const project = await createProject()
    await project.run(
      { page: `root.innerHTML = "<h1>Page</h1>"` },
      { modes: { wide: { viewport: { width: 1280, height: 720 } }, narrow: { viewport: { width: 640, height: 360 } } } }
    )
    const files = (await readdir(project.imagesDir, { recursive: true })).filter((file) => file.includes("."))
    const previews = files.filter((file) => file.endsWith(".webp"))

    expect(files).toHaveLength(3)
    expect(previews).toHaveLength(1)

    const preview = await readFile(path.join(project.imagesDir, previews[0]!))

    expect(preview.toString("latin1", 8, 12)).toBe("WEBP")
    expect(files).toContain(previews[0]!.replace(".webp", ".png"))
  })

  it("brings back an approved image that is missing, from whichever capture matches it", async () => {
    const project = await createProject()

    const approved = {
      same: `root.innerHTML = "<h1>Same</h1>"`,
      input: showInTurn("No focus ring", "No focus ring")
    }

    await project.acceptEverything(await project.run(approved))
    const listImages = async () => (await readdir(project.imagesDir, { recursive: true })).toSorted()
    const before = await listImages()
    // A fresh clone has the baselines, but none of the images.
    await rm(project.imagesDir, { recursive: true })

    const run = await project.run({ ...approved, input: showInTurn("Focus ring", "No focus ring") })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 2, unstable: 1 })
    expect(await listImages()).toEqual(before)

    const edited = await project.run({ same: `root.innerHTML = "<h1>Edited</h1>"` })

    expect(outcomeOf(edited, "same/default")).toMatchObject({ visual: { comparison: { status: "different" } } })
  })
})

it("saves the sizes of its pictures, and which ones are missing", async () => {
  const project = await createProject()
  const first = await project.run({ card: `root.innerHTML = "<h1>Before</h1>"` })
  await project.acceptEverything(first)
  await rm(project.imagesDir, { recursive: true })
  const second = await project.run({ card: `root.innerHTML = "<h1>After</h1>"` })

  expect(await project.records.loadRun(second.id)).toMatchObject({
    pictureSizes: { [imageOf(second, "card/default")!]: [400, 300] },
    missingPictures: [imageOf(first, "card/default")]
  })
})

it("captures a run in parts that join into the same result", async () => {
  const project = await createProject()
  const stories = { a: `root.innerHTML = "<h1>A</h1>"`, b: `root.innerHTML = "<h1>B</h1>"` }
  await project.acceptEverything(await project.run({ ...stories, removed: `root.innerHTML = "<h1>Old</h1>"` }))
  const whole = await project.run({ ...stories, c: `root.innerHTML = "<h1>C</h1>"` })
  const savedRuns = (await project.records.openRuns(10)).length

  // The fourth part has nothing to capture.
  const parts = await Promise.all(
    [1, 2, 3, 4].map(async (index) => {
      const part = { index, count: 4 }
      let plannedKeys: readonly string[] = []

      const run = await project.run(
        { ...stories, c: `root.innerHTML = "<h1>C</h1>"` },
        { part, onStart: ({ keys }) => void (plannedKeys = keys) }
      )

      return { part, plannedKeys, run, captures: null }
    })
  )

  const describeResults = ({ results }: typeof whole) =>
    results.map(({ key, outcome }) => [key, outcome.status === "captured" ? outcome.visual : outcome.status])

  expect(parts.map(({ run }) => run.results.length)).toEqual([2, 1, 1, 0])
  expect(describeResults(await joinInMemory(parts))).toEqual(describeResults(whole))
  expect(await project.records.openRuns(10)).toHaveLength(savedRuns)
})

const PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="red"/></svg>`

describe("capturing only what can have changed", () => {
  const heading = (text: string) => `root.innerHTML = "<h1>${text}</h1>"`

  const stories = {
    button: heading("Button"),
    card: heading("Card"),
    // It asks for a file that isn't part of the build, and another story asks another website.
    logo: `await fetch("/logo.svg"); ${heading("Logo")}`,
    online: `await fetch("http://localhost:9/font").catch(() => null); ${heading("Online")}`
  }

  const files = { "logo.svg": "<svg/>", "unused.svg": "<svg/>" }

  const describeResults = (results: RunRecord["results"]) =>
    results.map(({ key, outcome, unchangedSince }) => ({ key, outcome, unchangedSince }))

  async function createApprovedProject() {
    const project = await createProject()
    const { run, captures } = await project.runInFull(await createFakeViteStorybook(stories, { files }))
    await project.acceptEverything(run)

    return { project, captures }
  }

  it("leaves out the stories that load the same files, and reports them all", async () => {
    const { project, captures } = await createApprovedProject()

    const build = await createFakeViteStorybook(
      { ...stories, card: heading("Bigger card") },
      { files: { ...files, "unused.svg": "<svg><path/></svg>" } }
    )

    const whole = await project.run(build)
    const captured: string[] = []

    const run = await project.run(build, {
      onlyChangedSince: captures,
      onResult: ({ storyId }) => captured.push(storyId)
    })

    const [button, card, logo, online] = describeResults(run.results)

    expect(captured.toSorted()).toEqual(["card", "online"])
    expect([button, card, logo, online].map((result) => result?.unchangedSince)).toEqual([
      "abc",
      undefined,
      "abc",
      undefined
    ])
    // Capturing everything gives the same results.
    expect(summarizeRun(run)).toEqual({ ...summarizeRun(whole), notCaptured: 2 })
    expect([button, logo].map((result) => result?.outcome)).toMatchObject(
      ["button/default", "logo/default"].map((key) => ({ visual: { image: imageOf(whole, key) } }))
    )
  })

  it("captures everything after a change to a file that a story asked for", async () => {
    const { project, captures } = await createApprovedProject()
    let plan: RunPlan | undefined

    const run = await project.run(
      await createFakeViteStorybook(stories, { files: { ...files, "logo.svg": "<svg><path/></svg>" } }),
      { onlyChangedSince: captures, onStart: (started) => void (plan = started) }
    )

    expect(plan).toMatchObject({ total: 4, reason: expect.stringContaining("logo.svg changed") })
    expect(summarizeRun(run)).toMatchObject({ notCaptured: 0, unchanged: 4 })
  })

  it("captures everything after a change to the list of stabilizers", async () => {
    const { project, captures } = await createApprovedProject()
    const build = await createFakeViteStorybook(stories, { files })

    const planWith = async (stabilizers: StabilizerSettings) => {
      let plan: RunPlan | undefined
      await project.run(build, {
        stabilizers,
        onlyChangedSince: captures,
        onStart: (started) => void (plan = started)
      })

      return plan
    }

    // Only the story that asks another website.
    expect(await planWith({})).toMatchObject({ total: 1, reason: null })

    const reason = "Refracto or its settings changed"
    expect(await planWith({ fonts: false })).toMatchObject({ total: 4, reason })
    expect(await planWith({ wait: { whenFinished: () => undefined } })).toMatchObject({ total: 4, reason })
  })

  it("always captures a story that asks for another story's file in a way that its own files don't show", async () => {
    const project = await createProject()
    const show = (address: string) => `root.textContent = await (await fetch(${address})).text()`

    const createBuild = (text: string) =>
      createFakeViteStorybook(
        // Without a hash in its name, the file can change while the scripts stay the same.
        {
          button: heading("Button"),
          owner: show('"/assets/data.json"'),
          guest: show('"/assets/" + ["data", "json"].join(".")')
        },
        { files: { "assets/data.json": text } }
      )

    const { run, captures } = await project.runInFull(await createBuild("Before"))
    await project.acceptEverything(run)
    const { results } = await project.run(await createBuild("After"), { onlyChangedSince: captures })

    expect(results.map(({ storyId, unchangedSince }) => [storyId, unchangedSince ?? "captured"])).toEqual([
      ["button", "abc"],
      ["guest", "captured"],
      ["owner", "captured"]
    ])
    expect(summarizeRun({ ...run, results })).toMatchObject({ unchanged: 1, changed: 2 })
  })

  it("divides only what is left between machines, and joins it into a whole run", async () => {
    const { project, captures } = await createApprovedProject()
    const build = await createFakeViteStorybook({ ...stories, card: heading("Bigger card") }, { files })

    const parts = await Promise.all(
      [1, 2].map(async (index) => {
        const part = { index, count: 2 }
        let plannedKeys: readonly string[] = []

        const run = await project.run(build, {
          onlyChangedSince: captures,
          part,
          onStart: ({ keys }) => void (plannedKeys = keys)
        })

        return { part, plannedKeys, run, captures: null }
      })
    )

    // Each machine decides for its own two stories.
    expect(parts.map(({ run }) => run.results.map(({ unchangedSince }) => unchangedSince ?? "captured"))).toEqual([
      ["abc", "abc"],
      ["captured", "captured"]
    ])
    expect(summarizeRun(await joinInMemory(parts))).toMatchObject({
      total: 4,
      notCaptured: 2,
      unchanged: 3,
      changed: 1
    })
  })

  /** Shows a picture from another host, or its text if the browser may not use it. */
  const showPicture = (address: string, crossOrigin = "anonymous") =>
    `await new Promise((resolve) => root.append(Object.assign(new Image(), ${JSON.stringify({ crossOrigin, alt: "No picture", src: address })}, { onload: resolve, onerror: resolve })))`

  it("always captures a story whose answer from another host can't be compared", async () => {
    const host = await startHost(({ headers }, response) => {
      const access = { "access-control-allow-origin": headers.origin, "access-control-allow-credentials": "true" }
      response.writeHead(200, { ...access, "content-type": "image/svg+xml", "set-cookie": "member=yes" }).end(PICTURE)
    })

    const project = await createProject()

    const { captures } = await project.runInFull(
      await createFakeViteStorybook({
        visitor: showPicture(`${host}/public`),
        // The host can choose its answer by a cookie.
        member: `${showPicture(`${host}/sign-in`, "use-credentials")}; ${showPicture(`${host}/me`, "use-credentials")}`,
        // A script can show anything about an answer, such as its headers.
        reader: `root.textContent = (await fetch("${host}/public")).headers.get("content-type")`
      })
    )

    expect([...(captures?.stories.keys() ?? [])]).toEqual(["visitor/default"])
  })

  it("leaves out a story with a picture from another host for as long as the page gets the same one", async () => {
    let picture = PICTURE
    let isAllowed = true

    const host = await startHost(({ headers }, response) => {
      const access = isAllowed ? { "access-control-allow-origin": headers.origin } : {}
      response.writeHead(200, { ...access, "content-type": "image/svg+xml", "cache-control": "no-store" }).end(picture)
    })

    const project = await createProject()
    const build = await createFakeViteStorybook({ button: heading("Button"), online: showPicture(`${host}/logo.svg`) })
    const { run, captures } = await project.runInFull(build)
    await project.acceptEverything(run)
    const summarize = async () => summarizeRun(await project.run(build, { onlyChangedSince: captures }))

    expect(await summarize()).toMatchObject({ notCaptured: 2, unchanged: 2 })

    isAllowed = false

    expect(await summarize()).toMatchObject({ notCaptured: 1, unchanged: 1, changed: 1 })

    isAllowed = true
    picture = PICTURE.replace("red", "blue")

    expect(await summarize()).toMatchObject({ notCaptured: 1, unchanged: 1, changed: 1 })
  })

  it("leaves out stories that share a font from another host, which the browser loads only once", async () => {
    let requests = 0

    const host = await startHost((_request, response) => {
      requests += 1
      response
        .writeHead(200, {
          "access-control-allow-origin": "*",
          "content-type": "font/ttf",
          "cache-control": "max-age=3600"
        })
        .end(BOX_FONT)
    })

    const url = `${host}/boxes.ttf`
    const style = `<style>@font-face { font-family: Boxes; src: url(${url}) } h1 { font-family: Boxes }</style>`
    const names = ["one", "two", "three", "four", "five", "six"]
    const project = await createProject()

    const build = await createFakeViteStorybook(
      Object.fromEntries(names.map((name) => [name, `root.innerHTML = "${style}<h1>${name}</h1>"`]))
    )

    const { run, captures } = await project.runInFull(build)
    await project.acceptEverything(run)

    expect(requests).toBeLessThan(names.length)
    expect(summarizeRun(await project.run(build, { onlyChangedSince: captures }))).toMatchObject({ notCaptured: 6 })
  })

  it("carries pending reviews and approved stories through pushes and a revert", async () => {
    const project = await createProject()
    const build = (text: string) => createFakeViteStorybook({ card: heading(text), button: heading("Button") })
    const base = await project.runInFull(await build("Original"))
    await project.acceptEverything(base.run)
    let since: SavedCaptures = base.captures

    async function push(text: string) {
      const taken: string[] = []

      const run = await project.run(await build(text), {
        onlyChangedSince: since,
        onResult: ({ storyId }) => taken.push(storyId),
        onFinish: async (_run, results) => {
          since = results!
        }
      })

      return { taken, run }
    }

    const first = await push("Changed")
    expect(first.taken).toEqual(["card"])
    expect((await push("Changed")).taken).toEqual([])
    expect((await push("Different")).taken).toEqual(["card"])
    const reverted = await push("Changed")
    expect(reverted.taken).toEqual([])
    expect(summarizeRun(reverted.run)).toMatchObject({ changed: 1, notCaptured: 2, passed: false })
    expect(imageOf(reverted.run, "card/default")).toBe(imageOf(first.run, "card/default"))
    await project.acceptEverything(reverted.run)
    expect(summarizeRun((await push("Changed")).run)).toMatchObject({ unchanged: 2, notCaptured: 2, passed: true })
  }, 30000)

  it("finishes without a capture when nothing changed", async () => {
    const { project } = await createApprovedProject()
    const { online: _online, ...others } = stories
    const build = await createFakeViteStorybook(others, { files })
    const { captures } = await project.runInFull(build)

    expect(summarizeRun(await project.run(build, { onlyChangedSince: captures }))).toMatchObject({
      total: 4,
      notCaptured: 3,
      removed: 1
    })
  })
})

it("closes the browsers when something else goes wrong before the first capture", async () => {
  const project = await createProject()
  const onClose = vi.fn<() => void>()
  const build = await createFakeStorybook({ story: `root.innerHTML = "<h1>Story</h1>"` })
  await rm(path.join(build, "iframe.html"))

  await expect(project.run(build, { onClose })).rejects.toThrow("iframe.html")
  expect(onClose).toHaveBeenCalledOnce()
})

it("hands over the finished run before it waits for the browsers to close", async () => {
  const project = await createProject()
  const events: string[] = []
  await project.run(
    { story: `root.innerHTML = "<h1>Story</h1>"` },
    {
      onFinish: async (run) => void events.push(`finished ${run.results.length} story`),
      onClose: () => events.push("closing")
    }
  )

  expect(events).toEqual(["finished 1 story", "closing"])
})

describe("stories that fail", () => {
  it("gives a story that failed a second try, and says that it needed one", async () => {
    const project = await createProject()
    const show = `root.innerHTML = "<h1>Menu</h1>"`

    const failOnce = `
      if (window.name === "") {
        window.name = "tried"
        emit("playFunctionThrewException", new Error("Unable to find the menu"))
      }
      ${show}`

    await project.acceptEverything(await project.run({ menu: show }))
    const run = await project.run({ menu: failOnce })

    expect(summarizeRun(run)).toMatchObject({ passed: true, unchanged: 1, unstable: 1, failed: 0 })
  })

  it("gives a story that draws itself again the time that Storybook gives it, once it has failed without", async () => {
    const project = await createProject()

    // The hooks of a story only work until Storybook has waited for its animations.
    const redraw = `
      let hasHooks = true
      channel.on("storyFinished", () => { hasHooks = false })
      setTimeout(() => hasHooks || emit("storyThrewException", new Error("The hooks are gone")), 20)
      root.innerHTML = "<h1>Form</h1>"`

    const run = await project.run({ form: redraw })

    expect(summarizeRun(run)).toMatchObject({ new: 1, unstable: 1, failed: 0 })
  })

  it("captures a story on the screen that it chose, and the next one on the screen of the mode", async () => {
    const project = await createProject()
    const show = `root.innerHTML = "<h1>" + innerWidth + " by " + innerHeight + "</h1>"`

    const build = await createFakeStorybook(
      { phone: show, rotated: show, unknown: show, wide: show },
      { screens: { phone: "mobile1", rotated: { value: "mobile1", isRotated: true }, unknown: "no such screen" } }
    )

    const run = await project.run(build, { workers: 1 })

    expect(Object.fromEntries(run.results.map(({ key, viewport }) => [key, viewport]))).toEqual({
      "phone/default": { width: 320, height: 568 },
      "rotated/default": { width: 568, height: 320 },
      "unknown/default": undefined,
      "wide/default": undefined
    })
  })

  it("forgets what a story saved before it was opened on its own screen", async () => {
    const project = await createProject()
    const save = `if (localStorage.length > 0) throw new Error("Something is left"); localStorage.setItem("a", "1")`
    const build = await createFakeStorybook({ phone: save }, { screens: { phone: "mobile1" } })

    const run = await project.run(build)

    expect(outcomeOf(run, "phone/default")).toMatchObject({ status: "captured", visual: { unstable: false } })
  })

  it("keeps the screen of the picture that counts when the browser fails after it", async () => {
    let captures = 0

    const host = await startHost((_request, response) => {
      response.writeHead(200, { "access-control-allow-origin": "*" }).end(String(captures))
      captures += 1
    })

    const project = await createProject()

    const leaveLater = `
      if (innerWidth === 320 && (await (await fetch("${host}")).text()) !== "0") {
        location.href = "about:blank"
        await pause(60_000)
      }
      root.innerHTML = "<h1>Phone</h1>"`

    const run = await project.run(await createFakeStorybook({ phone: leaveLater }, { screens: { phone: "mobile1" } }))

    expect(captures).toBe(3)
    expect(run.results).toMatchObject([
      { viewport: { width: 320, height: 568 }, outcome: { status: "captured", visual: { unstable: true } } }
    ])
  })

  it("never keeps a picture of a story that hangs after it was taken, and still captures the rest", async () => {
    const project = await createProject()
    const hang = "const hang = () => { for (;;) {} }"
    const clock = `root.innerHTML = "<h1>Card</h1><time data-refracto-ignore>12:00</time>"`

    const run = await project.run(
      {
        "while-measured": `${hang}; root.innerHTML = "<h1>Card</h1>"; document.createRange = hang`,
        "while-hiding": `${hang}; ${clock}; Object.defineProperty(globalThis, "__REFRACTO_SHOW_IGNORED__", { set: hang })`,
        "while-showing": `${hang}; ${clock}; Object.defineProperty(globalThis, "__REFRACTO_SHOW_IGNORED__", { set() {}, get: () => hang })`,
        next: `root.innerHTML = "<h1>Next</h1>"`
      },
      { timeoutMs: 1500 }
    )

    expect(Object.fromEntries(run.results.map(({ key, outcome }) => [key, outcome]))).toMatchObject({
      ...Object.fromEntries(
        ["while-measured", "while-hiding", "while-showing"].map((id) => [
          `${id}/default`,
          { status: "failed", reason: "browser", message: "The story's page stopped responding.", image: null }
        ])
      ),
      "next/default": { status: "captured" }
    })
    // The only picture is the one of the last story.
    expect(
      (await readdir(project.imagesDir, { recursive: true })).filter((file) => file.endsWith(".png"))
    ).toHaveLength(1)
  })

  it("reports each kind of failure and still captures the rest", async () => {
    const project = await createProject()

    const run = await project.run(
      {
        fine: `root.innerHTML = "<h1>Fine</h1>"`,
        "gone-story": `emit("storyMissing", "gone-story")`,
        render: `emit("storyThrewException", new Error("Cannot read price"))`,
        play: `emit("playFunctionThrewException", new Error("Unable to find Save")); emit("storyFinished", { status: "error" })`,
        reporter: `emit("storyFinished", { status: "error", reporters: [{ type: "contrast-tool", status: "failed" }] })`,
        slow: `await pause(60_000)`,
        stuck: `for (;;) {}`,
        leaves: `location.href = "about:blank"; await pause(60_000)`
      },
      { timeoutMs: 1500 }
    )

    expect(outcomeOf(run, "fine/default")?.status).toBe("captured")
    expect(outcomeOf(run, "gone-story/default")).toMatchObject({ status: "failed", reason: "missing" })
    expect(outcomeOf(run, "render/default")).toEqual({
      status: "failed",
      reason: "render",
      message: "Cannot read price",
      image: expect.any(String),
      pictureSize: { width: 400, height: 300 },
      content: null,
      isKnown: false
    })
    expect(outcomeOf(run, "play/default")).toMatchObject({ reason: "play", message: "Unable to find Save" })
    expect(outcomeOf(run, "reporter/default")).toMatchObject({
      reason: "play",
      message: expect.stringContaining("contrast-tool")
    })
    expect(outcomeOf(run, "slow/default")).toMatchObject({ status: "failed", reason: "timeout" })
    expect(outcomeOf(run, "stuck/default")).toEqual({
      status: "failed",
      reason: "browser",
      message: "The story's page stopped responding.",
      image: null,
      content: null,
      isKnown: false
    })
    expect(outcomeOf(run, "leaves/default")).toMatchObject({
      status: "failed",
      reason: "browser",
      message: "The story left or reloaded its page."
    })
    expect(summarizeRun(run)).toMatchObject({ passed: false, new: 1, failed: 7 })
  })
})
