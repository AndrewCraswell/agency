import { readdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { createProject, outcomeOf } from "../fixtures/fakeProject.ts"
import { summarizeRun } from "./gate.ts"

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
      const [value] = crypto.getRandomValues(new Uint32Array(1))
      root.innerHTML = "<h1>" + value + "</h1>"`
    await project.acceptEverything(await project.run({ noise }))
    const run = await project.run({ noise })

    expect(outcomeOf(run, "noise/default")).toMatchObject({ visual: { status: "changed", unstable: true } })
  })

  it("compares with the previous environment after a browser upgrade, without passing on it", async () => {
    const project = await createProject()
    const first = await project.run({
      same: `root.innerHTML = "<h1>Same</h1>"`,
      edited: `root.innerHTML = "<h1>Before</h1>"`
    })
    await project.acceptEverything(first)

    // The same images, filed under an older environment, are what a browser upgrade leaves behind.
    const { id } = first.environment
    const baselines = path.join(project.baselinesDir, `${id}.json`)
    const manifest = await readFile(baselines, "utf8")
    await writeFile(path.join(project.baselinesDir, "older.json"), manifest.replace(id, "older"))
    await rm(baselines)
    const run = await project.run({
      same: `root.innerHTML = "<h1>Same</h1>"`,
      edited: `root.innerHTML = "<h1>After</h1>"`
    })

    expect(run.previousEnvironment?.id).toBe("older")
    expect(outcomeOf(run, "same/default")).toMatchObject({
      visual: { status: "new", previous: { comparison: { status: "same" } } }
    })
    expect(outcomeOf(run, "edited/default")).toMatchObject({
      visual: { status: "new", previous: { comparison: { status: "different" } } }
    })
    expect(summarizeRun(run)).toMatchObject({ passed: false, new: 2 })
  })

  it("saves no image for an unchanged story", async () => {
    const project = await createProject()
    const stories = { same: `root.innerHTML = "<h1>Same</h1>"` }
    await project.acceptEverything(await project.run(stories))
    const before = await readdir(project.imagesDir, { recursive: true })
    await project.run(stories)

    expect(await readdir(project.imagesDir, { recursive: true })).toEqual(before)
  })
})

describe("stories that fail", () => {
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
      message: "Cannot read price"
    })
    expect(outcomeOf(run, "play/default")).toEqual({ status: "failed", reason: "play", message: "Unable to find Save" })
    expect(outcomeOf(run, "reporter/default")).toMatchObject({
      reason: "play",
      message: expect.stringContaining("contrast-tool")
    })
    expect(outcomeOf(run, "slow/default")).toMatchObject({ status: "failed", reason: "timeout" })
    expect(outcomeOf(run, "stuck/default")).toEqual({
      status: "failed",
      reason: "browser",
      message: "The story's page stopped responding."
    })
    expect(outcomeOf(run, "leaves/default")).toMatchObject({ status: "failed", reason: "browser" })
    expect(summarizeRun(run)).toMatchObject({ passed: false, new: 1, failed: 7 })
  })
})
