import { execFile } from "node:child_process"
import { writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { promisify, stripVTControlCharacters } from "node:util"
import { localFiles } from "@better-apps/refracto/adapters/localFiles"
import type { ImageComparison, RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import type { TestRecord } from "@better-apps/refracto/contracts/testRecord"
import { initTestRepository } from "@better-apps/refracto/fixtures/gitRepository"
import { newStory, unstable, upgradedRun } from "@better-apps/refracto/fixtures/newStories"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { runCommand } from "@better-apps/refracto/project/processes"
import { PNG } from "pngjs"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

// Each command starts a new Node process, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 })

/** Creates a project with this run, in a git repository that has the branch checked out. */
async function createRepository(run: RunRecord, branch = run.branch) {
  const project = await createRunProject(run)
  initTestRepository(project.directory, { branch })
  const { loadRun } = localFiles({ runs: path.join(project.directory, ".refracto", "runs") })

  return { ...project, readRun: async (): Promise<RunRecord> => (await loadRun(run.id))! }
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

function failedStory(storyId: string, isKnown = false): StoryResult {
  return createResult({
    key: `${storyId}/default`,
    storyId,
    baseline: null,
    outcome: { status: "failed", reason: "play", message: "No button.", image: null, content: null, isKnown }
  })
}

it("approves images, and ignores accessibility issues only with a reason", async () => {
  const project = await createRepository(createRun([newStory("button"), newStory("card")]))
  const images = await project.refracto("approve", "button")

  expect(images.code).toBe(0)
  expect(images.output).toContain("Approved 1 image.")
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
  const everything = await project.refracto("approve", "--all")

  expect(everything.output).toContain("2 stories have new accessibility issues.")

  const rejected = await project.refracto("reject", "button")

  expect(rejected.output).toContain("Rejected 2 images.")
  expect(rejected.output).toContain("Rejected 1 issue in 1 story.")
  expect((await project.refracto("approve", "button")).output).not.toContain("accessibility issues")
  expect((await project.loadLatestRun())?.results.map(({ decisions }) => decisions)).toEqual([
    { image: "accepted", violations: "rejected" },
    { image: "accepted", violations: "rejected" },
    { image: "accepted", violations: null }
  ])
})

it("marks a story as flaky, and takes the mark off", async () => {
  const story = changedStory("chart", { status: "unavailable" })
  const project = await createRepository(createRun([story]))
  await project.saveBaselines({ "chart/default": story.baseline! })

  const marked = await project.refracto("flaky", "chart")
  expect(marked.output).toContain("Marked 1 story as flaky.")
  expect(await project.readBaselines()).toEqual({ "chart/default": { ...story.baseline, flaky: true } })

  await project.refracto("flaky", "chart", "--off")
  expect(await project.readBaselines()).toEqual({ "chart/default": story.baseline })

  expect((await project.refracto("flaky")).output).toContain("Name the stories to decide on")
  expect((await project.refracto("reject", "chart", "--note", "No")).output).toContain("--note needs --run")
  expect((await project.refracto("approve", "--undo")).output).toContain("--undo needs --run")
  expect((await project.refracto("reject", "chart", "--undo", "--run", "1")).output).toContain("your whole review")
})

it("leaves out only the stories that look different when approving everything after a browser upgrade", async () => {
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
  const { output } = await project.refracto("approve", "--all")

  expect(output).toContain("Approved 3 images.")
  expect(output).toContain("2 stories look different in the new environment.")
  expect(output).toContain("1 story couldn't be compared")
  expect(await project.readBaselines()).toMatchObject({
    "added/default": { image: "image-of-added" },
    "changed/default": { image: "image-of-changed" },
    "same/default": { image: "image-of-same" }
  })
  expect(Object.keys((await project.readBaselines()) ?? {})).toHaveLength(3)
})

it("approves a changed story without its approved image only when someone names it", async () => {
  const uncompared = changedStory("uncompared", { status: "unavailable" })
  const project = await createRepository(createRun([uncompared, newStory("added")]))
  await project.saveBaselines({ "uncompared/default": uncompared.baseline! })
  const everything = await project.refracto("approve", "--all")

  expect(everything.output).toContain("Approved 1 image.")
  expect(everything.output).toContain("1 story couldn't be compared")
  expect(everything.output).toContain("run Refracto on a version without the change, such as main")
  expect(everything.output).toContain("approve them by name")
  expect(await project.readBaselines()).toMatchObject({ "uncompared/default": { image: "old" } })

  await project.refracto("approve", "uncompared")

  expect(await project.readBaselines()).toMatchObject({ "uncompared/default": { image: "image-of-uncompared" } })
})

it("leaves the images of flaky stories out, and says so", async () => {
  const flaky = { ...changedStory("clock", { status: "same" }), isFlaky: true }
  const project = await createRepository(createRun([flaky, newStory("card")]))
  const { output } = await project.refracto("approve", "--all")

  expect(output).toContain("Approved 1 image.")
  expect(output).toContain("Left out 1 image of a flaky story.")
  expect(Object.keys((await project.readBaselines()) ?? {})).toEqual(["card/default"])
})

it("keeps both approvals when two commands run at the same time", async () => {
  const project = await createRepository(createRun([newStory("card"), newStory("icon")]))
  await Promise.all([project.refracto("approve", "card"), project.refracto("approve", "icon")])

  expect(Object.keys((await project.readBaselines()) ?? {})).toEqual(["card/default", "icon/default"])
  expect((await project.loadLatestRun())?.results.map(({ decisions }) => decisions.image)).toEqual([
    "accepted",
    "accepted"
  ])
})

it("approves a new story whose two captures disagreed only when someone names it", async () => {
  const project = await createRepository(createRun([newStory("added"), unstable(newStory("moving"))]))
  const everything = await project.refracto("approve", "--all")

  expect(everything.output).toContain("Approved 1 image.")
  expect(everything.output).toContain("1 new story is unstable")
  expect(everything.output).toContain("approve them by name")
  expect(Object.keys((await project.readBaselines()) ?? {})).toEqual(["added/default"])

  await project.refracto("approve", "moving")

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
  const one = await project.refracto("failures", "record", "dialog")

  expect(one.output).toContain("Recorded 1 failure.")
  expect(await project.readBaselines()).toEqual({
    "dialog/default": { image: null, violations: {}, failure },
    "fixed/default": fixed.baseline
  })

  const all = await project.refracto("failures", "record", "--all")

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
  const { code, output } = await project.refracto("failures", "record", "--all")

  expect(output).toContain("Only failures on the main branch can be recorded")
  expect(output).toContain("feature/dialogs")
  expect(code).toBe(2)
  expect(await project.readBaselines()).toBeUndefined()
  expect(await project.readRun()).toEqual(run)
})

it.each(["approve", "reject"])("doesn't %s stories from a branch that isn't checked out", async (command) => {
  const run = { ...createRun([newStory("button")]), branch: "feature/buttons" }
  const project = await createRepository(run, "main")
  const { code, output } = await project.refracto(command, "button")

  expect(output).toContain("This run is from the branch feature/buttons, but main is checked out.")
  expect(output).toContain("Switch to feature/buttons")
  expect(code).toBe(2)
  expect(await project.readBaselines()).toBeUndefined()
  expect(await project.readRun()).toEqual(run)
})

it("stays with the run on this computer when a variable only names the project", async () => {
  vi.stubEnv("REFRACTO_PROJECT", "shop")
  onTestFinished(() => void vi.unstubAllEnvs())
  const project = await createRepository(createRun([newStory("button")]))
  const { code, output } = await project.refracto("status", "--json")

  expect(code).toBe(1)
  expect(JSON.parse(output)).toMatchObject({ left: 1, stories: [{ id: "button" }] })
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
    project.refracto("approve", "button"),
    project.refracto("ignore", "button", "--reason", "Fix is planned")
  ])

  expect(before.output).toContain("\n1 with issues\n\nAccessibility, New button   1 new issue\n")
  expect(before.code).toBe(1)
  expect(JSON.parse(json.output)).toMatchObject({ left: 1, stories: [{ id: "button" }] })
  expect(json.code).toBe(1)
  expect(await project.refracto("status")).toMatchObject({
    code: 0,
    output: expect.stringContaining("Nothing left to review")
  })
})

it("shows one story to people and to scripts, and ends with the code that fits", async () => {
  const button = newStory("button")
  const passing = createResult({ key: "card/default", storyId: "card", hasTest: true })
  const project = await createRunProject(createRun([button, { ...button, key: "button/dark", mode: "dark" }, passing]))

  const [text, everyMode, oneMode, card] = await Promise.all([
    project.refracto("show", "button"),
    project.refracto("show", "button", "--json"),
    project.refracto("show", "button/dark", "--json"),
    project.refracto("show", "card", "--json")
  ])

  expect(stripVTControlCharacters(text.output)).toContain("Text must have enough contrast")
  expect(text.code).toBe(1)
  expect(JSON.parse(everyMode.output)).toMatchObject({
    run: { id: "run-1", branch: "main", commit: "abc", startedAt: "2026-01-01T00:00:00.000Z" },
    story: "button",
    passed: false,
    pictures: [
      { mode: "dark" },
      { mode: "default", status: ["accessibility", "new"], issues: [{ rule: "color-contrast" }], test: null }
    ]
  })
  expect(everyMode.code).toBe(1)
  expect(JSON.parse(oneMode.output)).toMatchObject({ pictures: [{ mode: "dark" }] })
  expect(JSON.parse(card.output)).toMatchObject({
    passed: true,
    pictures: [{ status: [], test: { status: "passed", steps: null, failure: null } }]
  })
  expect(card.code).toBe(0)
})

it("tells scripts whether the test failed, or the page after it", async () => {
  const timedOut = (mode: string, test: Partial<TestRecord>): StoryResult =>
    createResult({
      key: `button/${mode}`,
      storyId: "button",
      mode,
      hasTest: true,
      outcome: {
        status: "failed",
        reason: "timeout",
        message: "The story didn't finish within 30 seconds.",
        image: null,
        content: null,
        test: {
          durationMs: 20,
          renderMs: 10,
          steps: [{ name: "Open the menu", status: "passed", durationMs: 5 }],
          ...test
        }
      }
    })

  const project = await createRunProject(createRun([timedOut("page", {}), timedOut("test", { isUnfinished: true })]))

  const { code, output } = await project.refracto("show", "button", "--json")

  expect(JSON.parse(output)).toMatchObject({
    passed: false,
    pictures: [
      { mode: "page", test: { status: "passed" } },
      { mode: "test", test: { status: "failed" } }
    ]
  })
  expect(code).toBe(1)
})

it.each([
  ["no story and no --all", ["approve"], "Name the stories"],
  ["a story that isn't in the run", ["reject", "typo"], "no story named typo"],
  ["a mistyped story", ["show", "buton"], "Did you mean button?"],
  ["no story to show", ["show"], "also needs <story>"],
  ["an area of a picture without a change", ["show", "button", "--area", "1"], "Nothing changed in this picture"],
  ["an area for a script", ["show", "button", "--area", "1", "--json"], "leave --area out"],
  ["a page of a story that isn't in the run", ["open", "typo"], "no story named typo"],
  ["an unknown option", ["run", "--fast"], "There is no option --fast."],
  ["a mistyped option", ["approve", "button", "--al"], "Did you mean --all?"],
  ["an option without its value", ["ignore", "button", "--reason", "--all"], "--reason needs a value."],
  ["an option that is there twice", ["open", "--port", "1", "--port", "2"], "Use --port only once."],
  ["a value for an option without one", ["approve", "button", "--all=false"], "--all takes no value."],
  ["a name too many", ["status", "button"], "has no use for button"],
  ["a picture too few", ["diff", "old.png"], "also needs <after>"],
  ["both names and --all", ["reject", "button", "--all"], "Use story names or --all, not both."],
  ["a group without a command", ["ci"], "Name a command after refracto ci."],
  ["issues to ignore without a reason", ["ignore", "--all"], 'Give a reason, such as `--reason "Fix is planned"`.'],
  ["an empty reason", ["ignore", "--all", "--reason", " "], "Give a reason"],
  ["a worker count that isn't a number", ["run", "--workers", "many"], "whole number"],
  ["a review without a terminal", ["review"], "interactive terminal"],
  ["a mistyped command", ["statsu"], "Did you mean status?"],
  ["a story without a command", ["button--primary"], "Next: refracto run button--primary"],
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
  expect(JSON.parse(missing.output)).toEqual({
    error: { code: "failed", message: "There is no file typo.png.", next: null }
  })
  expect(missing.code).toBe(2)
})

it("exits with 2 when there is no run to decide on, and with 0 for help", async () => {
  const project = await createRunProject()

  expect(await project.refracto("approve", "--all")).toMatchObject({ code: 2 })
  expect(await project.refracto("status", "--json")).toMatchObject({
    code: 2,
    output: expect.stringContaining('"next": "refracto run"')
  })
  expect(await project.refracto("--help")).toMatchObject({ code: 0 })
})

it("rejects the image of a story together with its accessibility issues", async () => {
  const project = await createRepository(createRun([newStory("button")]))
  const { code, output } = await project.refracto("reject", "button")

  expect(output).toContain("Rejected 1 image.\nRejected 1 issue in 1 story.")
  expect((await project.loadLatestRun())?.results.map(({ decisions }) => decisions)).toEqual([
    { image: "rejected", violations: "rejected" }
  ])
  expect(code).toBe(0)
})

it("lists the stories that already fail on main when no verb follows the noun", async () => {
  const project = await createRunProject(createRun([failedStory("dialog", true), failedStory("menu")]))

  const [forPeople, forScripts] = await Promise.all([
    project.refracto("failures"),
    project.refracto("failures", "--json")
  ])

  // Colors depend on where the tests run.
  expect(stripVTControlCharacters(forPeople.output)).toBe(
    "\nAlready failing on main\n  Button / Primary (default)\n    No button.\n"
  )
  expect(forPeople.code).toBe(0)
  expect(JSON.parse(forScripts.output)).toEqual({ failures: [{ story: "dialog/default", message: "No button." }] })
})

it("answers a script with one JSON document, and keeps what is for people out of it", async () => {
  const project = await createRepository(createRun([newStory("button"), unstable(newStory("moving"))]))
  const main = fileURLToPath(new URL("main.ts", import.meta.url))

  // The options that every command has also work in front of its name.
  const ask = (...args: string[]) => promisify(execFile)("node", [main, "--json", "--cwd", project.directory, ...args])

  const issue = { story: "button", rule: "color-contrast" }
  const approved = await ask("approve", "--all")

  expect(JSON.parse(approved.stdout)).toEqual({
    approved: ["button/default"],
    skipped: [{ story: "moving/default", reason: "unstable" }],
    openIssues: [issue, { ...issue, story: "moving" }]
  })
  expect(approved.stderr).toContain("Approved 1 image.")
  expect(JSON.parse((await ask("ignore", "button", "--reason", "Fix is planned")).stdout)).toEqual({
    ignored: [issue],
    reason: "Fix is planned"
  })
  expect(JSON.parse((await ask("reject", "moving")).stdout)).toEqual({
    rejected: ["moving/default"],
    issues: [{ ...issue, story: "moving" }]
  })
})

it("says which version it is", async () => {
  const project = await createRunProject()
  const [text, json] = await Promise.all([project.refracto("--version"), project.refracto("--version", "--json")])

  expect(text).toMatchObject({ code: 0, output: expect.stringMatching(/^\d+\.\d+\.\d+\S*\s*$/) })
  expect(JSON.parse(json.output)).toEqual({ version: text.output.trim() })
})

it("explains a command that is part of a group with everything that people type for it", async () => {
  const project = await createRunProject()
  const { code, output } = await project.refracto("ci", "parts", "--help")

  expect(output).toContain("refracto ci parts [options]")
  expect(output).toContain("--build-dir <folder>")
  expect(output).toContain("--no-accessibility")
  expect(code).toBe(0)
})

it("keeps the command that only our own workflow uses out of the help and the suggestions", async () => {
  const project = await createRunProject()
  const [help, typo] = await Promise.all([project.refracto("ci", "--help"), project.refracto("ci", "folow")])

  expect(help.output).toContain("merge")
  expect(help.output).not.toContain("follow")
  expect(typo.output).not.toContain("follow")
})
