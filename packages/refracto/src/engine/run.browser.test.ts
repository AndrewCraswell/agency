import { readdir, readFile, rm } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { createProject, outcomeOf } from "../fixtures/fakeProject.ts"
import { summarizeRun } from "./gate.ts"
import { joinParts } from "./runParts.ts"

/**
 * A story that looks different from one capture to the next, in the given order. The window's name is the only thing that
 * Refracto doesn't clear between two captures by the same worker.
 */
const showInTurn = (...looks: string[]) => `
  const turn = Number(window.name)
  window.name = String(turn + 1)
  root.innerHTML = "<h1>" + ${JSON.stringify(looks)}[turn] + "</h1>"`

describe("comparing with baselines", () => {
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

  it("tells an unstable story apart from a changed one", async () => {
    const project = await createProject()
    const noise = `
      root.innerHTML = "<h1>" + performance.timeOrigin + "</h1>"`
    await project.acceptEverything(await project.run({ noise }))
    const run = await project.run({ noise })

    expect(outcomeOf(run, "noise/default")).toMatchObject({ visual: { status: "changed", unstable: true } })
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

it("captures a run in parts that join into the same result", async () => {
  const project = await createProject()
  const stories = { a: `root.innerHTML = "<h1>A</h1>"`, b: `root.innerHTML = "<h1>B</h1>"` }
  await project.acceptEverything(await project.run({ ...stories, removed: `root.innerHTML = "<h1>Old</h1>"` }))
  const whole = await project.run({ ...stories, c: `root.innerHTML = "<h1>C</h1>"` })
  const savedRuns = (await project.records.listRuns(10)).length
  // The fourth part has nothing to capture.
  const parts = await Promise.all(
    [1, 2, 3, 4].map(async (index) => {
      const part = { index, count: 4 }
      let plannedKeys: readonly string[] = []
      const run = await project.run(
        { ...stories, c: `root.innerHTML = "<h1>C</h1>"` },
        { part, onStart: ({ keys }) => void (plannedKeys = keys) }
      )

      return { part, plannedKeys, run }
    })
  )
  const describeResults = ({ results }: typeof whole) =>
    results.map(({ key, outcome }) => [key, outcome.status === "captured" ? outcome.visual : outcome.status])

  expect(parts.map(({ run }) => run.results.length)).toEqual([2, 1, 1, 0])
  expect(describeResults(joinParts(parts))).toEqual(describeResults(whole))
  expect(await project.records.listRuns(10)).toHaveLength(savedRuns)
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
