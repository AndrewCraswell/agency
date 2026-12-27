import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { PNG } from "pngjs"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import type { ImageComparison, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { initTestRepository } from "../fixtures/gitRepository.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createRunProject, newStory, unstable, upgradedRun } from "../fixtures/runProject.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { runCommand } from "./processes.ts"

// Each command starts a new Node process, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 })

/** Creates a project with this run, in a git repository that has the branch checked out. */
async function createRepository(run: RunRecord, branch = run.branch) {
  const project = await createRunProject(run)
  initTestRepository(project.directory, { branch })
  const runFile = path.join(project.directory, ".refracto", "runs", run.id, "run.json")

  return { ...project, readRun: async (): Promise<RunRecord> => JSON.parse(await readFile(runFile, "utf8")) }
}

function changedStory(storyId: string, comparison: ImageComparison): StoryResult {
  return createResult({
    key: `${storyId}/default`,
    storyId,
    outcome: {
      status: "captured",
      content: null,
      visual: { status: "changed", image: `image-of-${storyId}`, baseline: "old", comparison, unstable: false },
      accessibility: { status: "off" }
    }
  })
}

function failedStory(storyId: string): StoryResult {
  return createResult({
    key: `${storyId}/default`,
    storyId,
    baseline: null,
    outcome: { status: "failed", reason: "play", message: "No button.", image: null, content: null }
  })
}

it("accepts images, and ignores accessibility issues only with a reason", async () => {
  const project = await createRepository(createRun([newStory("button"), newStory("card")]))
  const images = await project.refracto("accept", "button")

  expect(images.code).toBe(0)
  expect(images.output).toContain("Accepted 1 image.")
  expect(images.output).toContain("1 story has new accessibility issues. To ignore them, use `refracto ignore`.")
  expect(await project.readBaselines()).toEqual({ "button/default": { image: "image-of-button", violations: {} } })

  const issues = await project.refracto("ignore", "button/default", "--reason", " The brand needs this color ")

  expect(issues.code).toBe(0)
  expect(issues.output).toContain("Ignored 1 issue in 1 story.")
  expect(await project.readBaselines()).toEqual({
    "button/default": { image: "image-of-button", violations: { "color-contrast": 2 } }
  })
  expect((await project.loadLatestRun())?.results.map(({ ignoreReasons }) => ignoreReasons)).toEqual([
    { "color-contrast": "The brand needs this color" },
    undefined
  ])
})

it("counts an issue once for every mode of a story, and only mentions those that nobody decided on", async () => {
  const button = newStory("button")
  const dark = { ...button, key: "button/dark", mode: "dark" }
  const project = await createRepository(createRun([button, dark, newStory("card")]))
  const everything = await project.refracto("accept", "--all")

  expect(everything.output).toContain("2 stories have new accessibility issues.")
  expect((await project.refracto("reject", "--issues", "button")).output).toContain("Rejected 1 issue in 1 story.")
  expect((await project.refracto("accept", "button")).output).not.toContain("accessibility issues")
  expect((await project.loadLatestRun())?.results.map(({ decisions }) => decisions)).toEqual([
    { image: "accepted", violations: "rejected" },
    { image: "accepted", violations: "rejected" },
    { image: "accepted", violations: null }
  ])
})

it("leaves out only the stories that look different when accepting everything after a browser upgrade", async () => {
  const run = upgradedRun()

  const changed = changedStory("changed", {
    status: "different",
    differentPixels: 9,
    totalPixels: 100,
    sizeChanged: false,
    areas: [],
    diffImage: "diff"
  })

  const project = await createRepository({
    ...run,
    results: [...run.results, newStory("added"), newStory("missing-image", { status: "unavailable" }), changed]
  })

  await project.saveBaselines({ "changed/default": changed.baseline! })
  const { output } = await project.refracto("accept", "--all")

  expect(output).toContain("Accepted 3 images.")
  expect(output).toContain("2 stories look different in the new environment.")
  expect(output).toContain("1 story couldn't be compared")
  expect(await project.readBaselines()).toMatchObject({
    "added/default": { image: "image-of-added" },
    "changed/default": { image: "image-of-changed" },
    "same/default": { image: "image-of-same" }
  })
  expect(Object.keys((await project.readBaselines()) ?? {})).toHaveLength(3)
})

it("accepts a changed story without its approved image only when someone names it", async () => {
  const uncompared = changedStory("uncompared", { status: "unavailable" })
  const project = await createRepository(createRun([uncompared, newStory("added")]))
  await project.saveBaselines({ "uncompared/default": uncompared.baseline! })
  const everything = await project.refracto("accept", "--all")

  expect(everything.output).toContain("Accepted 1 image.")
  expect(everything.output).toContain("1 story couldn't be compared")
  expect(everything.output).toContain("run Refracto on a version without the change, such as main")
  expect(everything.output).toContain("accept them by name")
  expect(await project.readBaselines()).toMatchObject({ "uncompared/default": { image: "old" } })

  await project.refracto("accept", "uncompared")

  expect(await project.readBaselines()).toMatchObject({ "uncompared/default": { image: "image-of-uncompared" } })
})

it("leaves the images of flaky stories out, and says so", async () => {
  const flaky = { ...changedStory("clock", { status: "same" }), isFlaky: true }
  const project = await createRepository(createRun([flaky, newStory("card")]))
  const { output } = await project.refracto("accept", "--all")

  expect(output).toContain("Accepted 1 image.")
  expect(output).toContain("Left out 1 image of a flaky story.")
  expect(Object.keys((await project.readBaselines()) ?? {})).toEqual(["card/default"])
})

it("keeps both approvals when two commands run at the same time", async () => {
  const project = await createRepository(createRun([newStory("card"), newStory("icon")]))
  await Promise.all([project.refracto("accept", "card"), project.refracto("accept", "icon")])

  expect(Object.keys((await project.readBaselines()) ?? {})).toEqual(["card/default", "icon/default"])
  expect((await project.loadLatestRun())?.results.map(({ decisions }) => decisions.image)).toEqual([
    "accepted",
    "accepted"
  ])
})

it("accepts a new story whose two captures disagreed only when someone names it", async () => {
  const project = await createRepository(createRun([newStory("added"), unstable(newStory("moving"))]))
  const everything = await project.refracto("accept", "--all")

  expect(everything.output).toContain("Accepted 1 image.")
  expect(everything.output).toContain("1 new story is unstable")
  expect(everything.output).toContain("accept them by name")
  expect(Object.keys((await project.readBaselines()) ?? {})).toEqual(["added/default"])

  await project.refracto("accept", "moving")

  expect(await project.readBaselines()).toMatchObject({ "moving/default": { image: "image-of-moving" } })
})

it("records the failures on main, and takes fixed stories off the list", async () => {
  const known = { reason: "render", message: "No theme." } as const

  const fixed = createResult({
    key: "fixed/default",
    storyId: "fixed",
    baseline: { image: "old", violations: {}, failure: known }
  })

  const project = await createRepository(createRun([failedStory("dialog"), failedStory("menu"), fixed]))
  await project.saveBaselines({ "fixed/default": fixed.baseline! })
  const failure = { reason: "play", message: "No button." }
  const one = await project.refracto("accept", "--failures", "dialog")

  expect(one.output).toContain("Recorded 1 failure.")
  expect(await project.readBaselines()).toEqual({
    "dialog/default": { image: null, violations: {}, failure },
    "fixed/default": fixed.baseline
  })

  const all = await project.refracto("accept", "--failures", "--all")

  expect(all.output).toContain("Recorded 2 failures.")
  expect(all.output).toContain("1 story no longer fails")
  expect(all.code).toBe(0)
  expect(await project.readBaselines()).toEqual({
    "dialog/default": { image: null, violations: {}, failure },
    "fixed/default": { image: "old", violations: {} },
    "menu/default": { image: null, violations: {}, failure }
  })
})

it("doesn't let a branch record its own failures", async () => {
  const run = { ...createRun([failedStory("dialog")]), branch: "feature/dialogs" }
  const project = await createRepository(run)
  const { code, output } = await project.refracto("accept", "--failures", "--all")

  expect(output).toContain("Only failures on the main branch can be recorded")
  expect(output).toContain("feature/dialogs")
  expect(code).toBe(2)
  expect(await project.readBaselines()).toBeUndefined()
  expect(await project.readRun()).toEqual(run)
})

it.each(["accept", "reject"])("doesn't %s stories from a branch that isn't checked out", async (command) => {
  const run = { ...createRun([newStory("button")]), branch: "feature/buttons" }
  const project = await createRepository(run, "main")
  const { code, output } = await project.refracto(command, "button")

  expect(output).toContain("This run is from the branch feature/buttons, but main is checked out.")
  expect(output).toContain("Switch to feature/buttons")
  expect(code).toBe(2)
  expect(await project.readBaselines()).toBeUndefined()
  expect(await project.readRun()).toEqual(run)
})

it("says how the run stands without colors for another program, and ends with the code that fits", async () => {
  // In a terminal and in CI, the output has colors.
  vi.stubEnv("CI", "")
  vi.stubEnv("FORCE_COLOR", undefined)
  onTestFinished(() => void vi.unstubAllEnvs())
  const project = await createRepository(createRun([newStory("button")]))
  const before = await project.refracto("status")
  const json = await project.refracto("status", "--json")
  await Promise.all([
    project.refracto("accept", "button"),
    project.refracto("ignore", "button", "--reason", "Fix is planned")
  ])

  expect(before.output).toContain("\n1 story: 1 left to review.\n")
  expect(before.code).toBe(1)
  expect(JSON.parse(json.output)).toMatchObject({ left: 1, stories: [{ id: "button" }] })
  expect(json.code).toBe(1)
  expect(await project.refracto("status")).toMatchObject({
    code: 0,
    output: expect.stringContaining("1 story: nothing left to review.")
  })
})

it.each([
  ["no story and no --all", ["accept"], "Name the stories"],
  ["a story that isn't in the run", ["reject", "typo"], "no story named typo"],
  ["an unknown option", ["run", "--fast"], "unknown option"],
  ["issues to ignore without a reason", ["ignore", "--all"], 'Give a reason, such as `--reason "Fix is planned"`.'],
  ["an empty reason", ["ignore", "--all", "--reason", " "], "Give a reason"],
  ["a worker count that isn't a number", ["run", "--workers", "many"], "whole number"],
  ["a review without a terminal", ["review"], "interactive terminal"],
  ["a mistyped command", ["statsu"], "Did you mean status?"],
  ["a story without a command", ["button--primary"], "use `refracto run button--primary`"],
  ["named stories in a part", ["run", "button", "--part", "1/2"], "Use story names or --part, not both."],
  ["named stories that changed", ["run", "button", "--only-changed"], "Use story names or --only-changed, not both."]
])("exits with 2 for %s", async (_name, args, message) => {
  const project = await createRunProject(createRun([newStory("button")]))
  const { code, output } = await project.refracto(...args)

  expect(output).toContain(message)
  expect(code).toBe(2)
})

it("exits with 2 for named stories on a build machine, whose check is about the whole project", async () => {
  const project = await createRunProject()
  vi.stubEnv("GITHUB_ACTIONS", "true")
  onTestFinished(() => void vi.unstubAllEnvs())
  const { code, output } = await project.refracto("run", "button")

  expect(output).toContain("On GitHub Actions, a run has to be about every story.")
  expect(code).toBe(2)
})

it("compares two pictures in a folder without a project, and ends with the code that fits", async () => {
  const folder = await createTemporaryFolder()

  const draw = (gray: number) => {
    const picture = new PNG({ width: 4, height: 4 })
    picture.data.fill(gray)

    return PNG.sync.write(picture)
  }

  await Promise.all([
    writeFile(path.join(folder, "old.png"), draw(255)),
    writeFile(path.join(folder, "new.png"), draw(200))
  ])
  const main = fileURLToPath(new URL("main.ts", import.meta.url))
  const compare = (...args: string[]) => runCommand("node", [main, "diff", ...args], folder)

  const [same, different, missing] = await Promise.all([
    compare("old.png", "old.png"),
    compare("old.png", "new.png", "--json"),
    compare("old.png", "typo.png", "--json")
  ])

  expect(same.code).toBe(0)
  expect(different.code).toBe(1)
  expect(JSON.parse(different.output)).toMatchObject({ share: 1, difference: "new.difference.png" })
  expect(missing).toMatchObject({ code: 2, output: expect.stringContaining("There is no file typo.png.") })
})

it("exits with 2 when there is no run to decide on, and with 0 for help", async () => {
  const project = await createRunProject()

  expect(await project.refracto("accept", "--all")).toMatchObject({ code: 2 })
  expect(await project.refracto("status", "--json")).toMatchObject({
    code: 2,
    output: expect.stringContaining("Start one with `refracto run`.")
  })
  expect(await project.refracto("--help")).toMatchObject({ code: 0 })
})
