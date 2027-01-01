import { readFile } from "node:fs/promises"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import { localFolder } from "@better-apps/refracto/adapters/localFolder"
import type {
  AccessibilityResult,
  RunRecord,
  StoryResult,
  VisualResult
} from "@better-apps/refracto/contracts/runRecord"
import { writeBlob } from "@better-apps/refracto/engine/blobs"
import { contrast, createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { hashBytes } from "@better-apps/refracto/hash"
import { briefRun } from "@better-apps/refracto/review/local/briefRun"
import { sliceRun } from "@better-apps/refracto/slicedRun"
import { PNG } from "pngjs"
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"
import { testPng } from "./fixtures/testPng.ts"
import { status, type StatusFlags } from "./status.ts"

const imageBytes = (name: string) => (name === "before" || name === "after" ? testPng(name) : Buffer.from(name))

const passed = { status: "checked", reused: false, strict: false, violations: [] } as const
const accepted = { image: "accepted", violations: null } as const
const rejected = { image: "rejected", violations: null } as const

/** Runs the command in a project with this run, two hours after the run started. */
async function readStatus(run: RunRecord, flags: StatusFlags = {}, images: readonly string[] = []) {
  const project = await createRunProject(run)
  const blobs = localFolder(path.join(project.directory, ".refracto", "images"))
  await Promise.all(images.map((image) => writeBlob(blobs, imageBytes(image))))
  const startFolder = process.cwd()
  process.chdir(project.directory)
  onTestFinished(() => process.chdir(startFolder))
  vi.useFakeTimers({ toFake: ["Date"], now: Date.parse(run.startedAt) + 2 * 60 * 60 * 1000 })
  onTestFinished(() => void vi.useRealTimers())
  // In CI, the output has colors and symbols.
  vi.stubEnv("CI", "")
  vi.stubEnv("FORCE_COLOR", undefined)
  onTestFinished(() => void vi.unstubAllEnvs())
  const write = vi.spyOn(process.stdout, "write").mockClear().mockReturnValue(true)
  onTestFinished(() => write.mockRestore())
  const code = await status(flags)
  const output = write.mock.calls.map(([text]) => String(text)).join("")

  return {
    code,
    // Colors depend on where the tests run.
    output: stripVTControlCharacters(output),
    readPicture: (file: string) => readFile(path.join(project.directory, file))
  }
}

async function readJson(run: RunRecord, images?: readonly string[]) {
  const { output, ...rest } = await readStatus(run, { json: true }, images)
  const report: unknown = JSON.parse(output)

  return { ...rest, report }
}

function story(storyId: string, overrides: Partial<StoryResult> = {}): StoryResult {
  const mode = overrides.mode ?? "light"

  return createResult({ key: `${storyId}/${mode}`, storyId, title: "Card", name: storyId, mode, ...overrides })
}

function captured(visual: VisualResult, accessibility: AccessibilityResult = passed): Pick<StoryResult, "outcome"> {
  return { outcome: { status: "captured", visual, accessibility, content: null } }
}

function changed(
  differentPixels = 643,
  hashes = { image: "new", baseline: "old" },
  accessibility: AccessibilityResult = passed
): Pick<StoryResult, "outcome"> {
  const comparison = { differentPixels, totalPixels: 10_000, sizeChanged: false, areas: [] }

  return captured(
    { status: "changed", ...hashes, comparison: { status: "different", ...comparison }, unstable: false },
    accessibility
  )
}

function failed(message: string, { image = null, isKnown = false }: { image?: string | null; isKnown?: boolean } = {}) {
  return { outcome: { status: "failed", reason: "play", message, image, content: null, isKnown } } as const
}

function lowContrast(elementCount: number): AccessibilityResult {
  return { ...passed, violations: [{ ...contrast, elements: contrast.elements.slice(0, elementCount), isNew: true }] }
}

function breaksContrast(elementCount: number): Pick<StoryResult, "outcome"> {
  return captured({ status: "unchanged", image: "old", unstable: false }, lowContrast(elementCount))
}

const isNew = captured({ status: "new", image: "new", previous: null })

/** The first lines of a run of the fixture, with its title and when it started at the two ends of a line. */
const heading = (branch = "main") => `\nBigger buttons${" ".repeat(75)}2 hours ago\n${branch}, Ada Kowalski\n\n`

describe("for people", () => {
  it("counts every story by what it needs, and lists the ones that need something", async () => {
    const message = "\u001B[31mexpected 'Submit form?' to equal 'Success'\u001B[39m\n\nReceived:\n  Submit form?"

    const run = createRun([
      story("unchanged"),
      story("dialog", { title: "Dialog", name: "Default", ...failed(message) }),
      story("form", { title: "Button", name: "In a form", ...breaksContrast(1) }),
      story("settled", { ...breaksContrast(1), decisions: { image: null, violations: "accepted" } }),
      story("wide", changed()),
      story("tall", { ...changed(), decisions: accepted }),
      story("added", isNew),
      story("gone", { outcome: { status: "removed" } })
    ])

    const { code, output } = await readStatus({ ...run, branch: "user/lydia/dialog-buttons" })

    expect(output).toBe(`${heading("user/lydia/dialog-buttons")}\
1 failed, 1 with issues, 1 changed, 1 new, 1 removed, 2 approved, 1 unchanged

Failed            dialog   expected 'Submit form?' to equal 'Success'
Accessibility     form     1 new issue
Changed           wide     light, 6.4%
New               added    light
Removed           gone     light

> refracto review                 Go through them
`)
    expect(code).toBe(1)
  })

  it("lists a story once, and names the modes only when they differ", async () => {
    const { output } = await readStatus(
      createRun([
        story("everywhere", failed("No button.")),
        story("everywhere", { mode: "dark", ...failed("No button.") }),
        story("different", failed("No theme.")),
        story("different", { mode: "dark", ...failed("No button.") }),
        story("different", { mode: "small" }),
        story("wide", changed()),
        story("wide", { mode: "dark", ...changed() })
      ])
    )

    expect(output).toContain("Failed            everywhere   No button.\n")
    expect(output).toContain("Failed            different    No button. (dark) No theme. (light)\n")
    expect(output).toContain("Changed           wide         2 modes, up to 6.4%\n")
  })

  it("shows only as many failures as fit, unless someone asks for all of them", async () => {
    const failures = Array.from({ length: 300 }, (_, index) => story(`story-${index}`, failed("No theme.")))
    const { output } = await readStatus(createRun(failures))
    const all = await readStatus(createRun(failures), { all: true })

    expect(output.split("\n").length).toBeLessThanOrEqual(40)
    expect(output).toContain("\n272 more\n")
    // Nobody can accept a failure, so a review has no question to ask.
    expect(output).toContain("> refracto run                    Check again after a fix\n> refracto status --all")
    expect(output).not.toContain("refracto review")
    expect(all.output.match(/No theme\./g)).toHaveLength(300)
    expect(all.output).not.toContain("--all")
  })

  it("has nothing left once everything is approved", async () => {
    const run = createRun([story("wide", { ...changed(), decisions: accepted }), story("unchanged")])
    const { code, output } = await readStatus(run)

    expect(output).toBe(`${heading()}1 approved, 1 unchanged\n\n* Nothing left to review\n`)
    expect(code).toBe(0)
  })

  it("doesn't count a rejected story as left, but still fails", async () => {
    const results = [story("wide", { ...changed(), decisions: rejected }), story("added", isNew)]
    const both = await readStatus(createRun(results))
    const onlyRejected = await readStatus(createRun(results.slice(0, 1)))

    expect(both.output).toContain("1 new, 1 rejected\n")
    expect(both.output).toContain("> refracto review")
    expect(onlyRejected.output).toContain("Rejected          wide   light, 6.4%\n\n> refracto run ")
    expect(onlyRejected.code).toBe(1)
  })

  it("leaves out failures that main has too", async () => {
    const { code, output } = await readStatus(createRun([story("known", failed("No button.", { isKnown: true }))]))

    expect(output).toBe(`${heading()}1 already failing on main\n\n* Nothing left to review\n`)
    expect(code).toBe(0)
  })
})

it("leaves out what a flaky story does on its own, but not its new violations or a mode that is gone", async () => {
  const run = createRun(
    [
      story("clock", changed()),
      story("clock", { mode: "dark", ...failed("Too slow.") }),
      story("added", isNew),
      story("form", breaksContrast(1)),
      story("map", changed()),
      story("map", { mode: "dark", outcome: { status: "removed" } })
    ].map((result) => ({ ...result, isFlaky: true }))
  )

  const people = await readStatus(run)
  const { code, report } = await readJson(run)
  const onlyFlaky = await readStatus({ ...run, results: run.results.slice(0, 3) })

  expect(people.output).toBe(`${heading()}\
1 with issues, 1 removed, 2 flaky

Accessibility     form   1 new issue
Removed           map    dark

> refracto review                 Go through them
`)
  expect(code).toBe(1)
  expect(report).toMatchObject({
    left: 2,
    stories: [
      { id: "form", status: ["accessibility"] },
      { id: "map", mode: "dark", status: ["removed"] }
    ]
  })
  expect(onlyFlaky.output).toBe(`${heading()}2 flaky\n\n* Nothing left to review\n`)
  expect(onlyFlaky.code).toBe(0)
})

describe("for scripts", () => {
  const folder = ".refracto/runs/run-1/images"
  const hashOf = (image: string) => hashBytes(imageBytes(image))
  const hashes = { image: hashOf("after"), baseline: hashOf("before") }

  const different = {
    status: "different",
    differentPixels: 643,
    totalPixels: 10_000,
    sizeChanged: true,
    areas: [[8, 16, 100, 40]]
  } as const

  /** What says whether the result is still about the code as it is now. */
  const origin = { branch: "main", commit: "abc", startedAt: "2026-01-01T00:00:00.000Z" }

  const notCompared = { share: null, sizeChanged: null, areas: null, difference: null }

  it("lists each mode that needs something, the most urgent first, with pictures that exist", async () => {
    const run = createRun([
      story("unchanged"),
      story("approved", { ...changed(), decisions: accepted }),
      story("wide", { mode: "dark", ...changed(643, hashes) }),
      story("wide", changed(1, hashes)),
      story("dialog", { baseline: null, ...failed("No button.", { image: hashOf("failure") }) })
    ])

    const { code, report, readPicture } = await readJson(run, ["before", "after", "failure"])

    const pictures = (name: string) => ({
      before: `${folder}/${name}/before.png`,
      after: `${folder}/${name}/after.png`,
      ...(name.startsWith("wide/") && { difference: `${folder}/${name}/difference.png` })
    })

    const all = {
      file: "src/Button.stories.tsx",
      rejected: [],
      capturesDisagreed: false,
      markedFlaky: false,
      issues: [],
      review: null
    }

    const wide = {
      ...all,
      id: "wide",
      status: ["changed"],
      error: null,
      sizeChanged: false,
      areas: []
    }

    const dialog = { ...all, ...notCompared, id: "dialog", mode: "light", status: ["failed"], error: "No button." }

    expect(report).toEqual({
      ...origin,
      onlyStories: null,
      passed: false,
      left: 2,
      unreachableHosts: [],
      stories: [
        { ...dialog, ...pictures("dialog/light"), before: null },
        { ...wide, mode: "dark", share: 0.0643, ...pictures("wide/dark") },
        { ...wide, mode: "light", share: 0.0001, ...pictures("wide/light") }
      ]
    })
    expect(await readPicture(`${folder}/wide/dark/before.png`)).toEqual(imageBytes("before"))
    expect(await readPicture(`${folder}/wide/dark/after.png`)).toEqual(imageBytes("after"))
    expect(await readPicture(`${folder}/dialog/light/after.png`)).toEqual(imageBytes("failure"))
    expect(code).toBe(1)
  })

  it("shows where a picture differs, for a changed story and for one that is only new to this browser", async () => {
    const { baseline, image } = hashes
    const { environment } = createRun([])

    const run = createRun([
      story("wide", captured({ status: "changed", image, baseline, comparison: different, unstable: false })),
      story(
        "upgraded",
        captured({ status: "new", image, previous: { environment, image: baseline, comparison: different } })
      ),
      story("added", { ...isNew, file: null })
    ])

    const { report, readPicture } = await readJson(run, ["before", "after"])
    const measured = { share: 0.0643, sizeChanged: true, areas: [[8, 16, 100, 40]] }

    expect(report).toMatchObject({
      stories: [
        { id: "wide", ...measured, difference: `${folder}/wide/light/difference.png` },
        { id: "added", file: null, ...notCompared },
        { id: "upgraded", ...measured, difference: `${folder}/upgraded/light/difference.png` }
      ]
    })
    const diff = PNG.sync.read(await readPicture(`${folder}/upgraded/light/difference.png`))
    expect([...diff.data.subarray(0, 4)]).toEqual([255, 0, 0, 255])
  })

  it("says why a story failed without the colors of the message", async () => {
    const message = "\u001B[31mexpected 'Submit' to equal 'Success'\u001B[39m\n\nReceived:\n  Submit\n"
    const { report } = await readJson(createRun([story("dialog", failed(message))]))

    expect(report).toMatchObject({
      stories: [{ status: ["failed"], error: "expected 'Submit' to equal 'Success'\n\nReceived:\n  Submit" }]
    })
  })

  it("lists the accessibility issues that keep a story from passing, with what to fix and where", async () => {
    const unchanged = { status: "unchanged", image: "old", unstable: false } as const
    const { rule, impact, help, helpUrl, elements } = contrast
    const known = { ...contrast, rule: "known", isNew: false }
    const issues = { ...passed, violations: [{ ...contrast, isNew: true }, known] }
    const brokenCheck = { status: "failed", message: "axe took too long." } as const

    const { report } = await readJson(
      createRun([
        story("new-issue", captured(unchanged, issues)),
        story("strict", captured(unchanged, { ...issues, strict: true })),
        story("broken-check", captured(unchanged, brokenCheck)),
        story("ignored", { ...changed(643, hashes, issues), decisions: { image: null, violations: "accepted" } })
      ])
    )

    const described = {
      rule,
      impact,
      help,
      helpUrl,
      elements: elements.map(({ target, html, message, box }) => ({ target, html, message, area: box }))
    }

    expect(report).toMatchObject({
      stories: [
        { id: "ignored", status: ["changed"], issues: [] },
        { id: "broken-check", status: ["accessibility"], error: "axe took too long.", issues: [] },
        { id: "new-issue", error: null, share: 0, sizeChanged: false, areas: [], difference: null },
        { id: "strict", issues: [described, { ...described, rule: "known" }] }
      ]
    })
    expect(report).toHaveProperty("stories.2.issues", [described])
  })

  it("lists every problem that nobody accepted, and which ones someone rejected", async () => {
    const both = changed(643, hashes, lowContrast(1))

    const { report } = await readJson(
      createRun([
        story("open", both),
        story("picture-rejected", { ...both, decisions: { image: "rejected", violations: null } }),
        story("violations-rejected", { ...both, decisions: { image: null, violations: "rejected" } }),
        story("both-rejected", { ...both, decisions: { image: "rejected", violations: "rejected" } }),
        story("picture-accepted", { ...both, decisions: { image: "accepted", violations: null } })
      ])
    )

    const status = ["changed", "accessibility"]

    expect(report).toMatchObject({
      left: 2,
      stories: [
        { id: "both-rejected", status, rejected: status },
        { id: "open", status, rejected: [] },
        { id: "picture-rejected", status, rejected: ["changed"] },
        { id: "violations-rejected", status, rejected: ["accessibility"] },
        { id: "picture-accepted", status: ["accessibility"], rejected: [] }
      ]
    })
  })

  it("has null for a picture that isn't on this machine", async () => {
    const { report } = await readJson(
      createRun([
        story("wide", changed(643, hashes)),
        story("gone", { baseline: { image: hashOf("lost"), violations: {} }, outcome: { status: "removed" } })
      ]),
      ["after"]
    )

    expect(report).toMatchObject({
      stories: [
        { id: "wide", before: null, after: `${folder}/wide/light/after.png`, difference: null },
        { id: "gone", status: ["removed"], share: null, before: null, after: null }
      ]
    })
  })

  it("links to the dashboard where there is one", async () => {
    vi.stubEnv("REFRACTO_ADDRESS", "https://refracto.example.com")
    onTestFinished(() => void vi.unstubAllEnvs())
    const { report } = await readJson(createRun([story("card--wide", changed())]))

    expect(report).toMatchObject({ stories: [{ review: "https://refracto.example.com/runs/run-1/card--wide" }] })
  })

  it("has no stories once everything is approved", async () => {
    const { code, report } = await readJson(createRun([story("wide", { ...changed(), decisions: accepted })]))

    expect(report).toEqual({ ...origin, onlyStories: null, passed: true, left: 0, unreachableHosts: [], stories: [] })
    expect(code).toBe(0)
  })

  it("says when a difference may not come from a change", async () => {
    const { image, baseline } = hashes
    const looks = { status: "changed", image, baseline, comparison: different } as const

    const run = createRun([
      story("steady", captured({ ...looks, unstable: false })),
      story("disagreed", captured({ ...looks, unstable: true })),
      story("earlier", captured({ ...looks, unstable: true, unstableInRun: "run-0" })),
      story("flaky", { ...captured({ ...looks, unstable: false }), isFlaky: true, decisions: rejected }),
      story("broken", failed("No button."))
    ])

    const { report } = await readJson({ ...run, unreachableHosts: ["fonts.example.com"] })

    expect(report).toMatchObject({
      unreachableHosts: ["fonts.example.com"],
      stories: expect.arrayContaining([
        expect.objectContaining({ id: "steady", capturesDisagreed: false, markedFlaky: false }),
        expect.objectContaining({ id: "disagreed", capturesDisagreed: true, markedFlaky: false }),
        expect.objectContaining({ id: "earlier", capturesDisagreed: true, markedFlaky: false }),
        expect.objectContaining({ id: "flaky", capturesDisagreed: false, markedFlaky: true }),
        expect.objectContaining({ id: "broken", capturesDisagreed: false, markedFlaky: false })
      ])
    })
  })

  it("never says that the project passed after a run of named stories, and lists the ones that pass last", async () => {
    const unchanged = story("card", captured({ status: "unchanged", image: hashOf("card"), unstable: false }))
    const run = { ...createRun([unchanged, story("wide", changed())]), onlyStories: ["card", "wide"] }
    const { code, report, readPicture } = await readJson(run, ["card"])
    const picture = ".refracto/runs/run-1/images/card/light/after.png"

    expect(report).toMatchObject({
      onlyStories: ["card", "wide"],
      passed: null,
      left: 1,
      stories: [
        { id: "wide", status: ["changed"] },
        { id: "card", status: [], share: 0, sizeChanged: false, areas: [], after: picture, difference: null }
      ]
    })
    expect(await readPicture(picture)).toEqual(imageBytes("card"))
    expect(code).toBe(1)

    const passing = await readStatus({ ...run, results: [unchanged] })

    expect(passing.output).toContain("* Nothing left to review\n\nThis run is only about the stories you named.\n")
    expect(passing.code).toBe(0)
  })

  it("counts what is left like the review app, and names what was rejected", async () => {
    const run = createRun([
      story("dialog", failed("No button.")),
      story("half", { ...changed(), decisions: accepted }),
      story("half", { mode: "dark", ...changed() }),
      story("wide", { ...changed(), decisions: rejected }),
      story("tall", { ...changed(), decisions: accepted }),
      story("form", breaksContrast(1))
    ])

    const { report } = await readJson(run)

    const { view } = await briefRun(sliceRun(run), async () => null)

    expect(report).toMatchObject({ passed: false, left: 3 })
    expect(view.counts).toMatchObject({ open: 3, rejected: 1 })
    expect(report).toMatchObject({
      stories: expect.arrayContaining([
        expect.objectContaining({ id: "wide", status: ["changed"], rejected: ["changed"] }),
        expect.objectContaining({ id: "half", mode: "dark", status: ["changed"], rejected: [] }),
        expect.objectContaining({ id: "form", status: ["accessibility"], share: 0 })
      ])
    })
  })
})

it("prints every story in JSON, including a late failure ahead of changes on earlier pages", async () => {
  const changes = Array.from({ length: 501 }, (_, index) =>
    story("button-" + String(index).padStart(3, "0"), changed(index + 1))
  )

  const failure = story("z-dialog", failed("Could not open " + "x".repeat(100000)))
  const { output, code } = await readStatus(createRun([...changes, failure]), { json: true })
  const result: { left: number; stories: { id: string }[] } = JSON.parse(output)
  expect(code).toBe(1)
  expect(result.left).toBe(502)
  expect(result.stories.map(({ id }) => id)).toEqual(["z-dialog", ...changes.map(({ storyId }) => storyId).reverse()])
})

it("prints all stories once across terminal batches", async () => {
  const changes = Array.from({ length: 37 }, (_, index) =>
    story("button-" + String(index).padStart(3, "0"), changed(index + 1))
  )

  const { output } = await readStatus(createRun(changes), { all: true })
  expect(output.match(/button-\d+/g)).toEqual(changes.map(({ storyId }) => storyId).reverse())
  expect(output.match(/Bigger buttons/g)).toHaveLength(1)
})

it("keeps the first screen of status in priority order and counts stories outside it", async () => {
  const changes = Array.from({ length: 501 }, (_, index) =>
    story("button-" + String(index).padStart(3, "0"), changed(index + 1))
  )

  const { output } = await readStatus(createRun([...changes, story("z-dialog", failed("Could not open"))]))
  const shown = output.match(/button-\d+|z-dialog/g) ?? []
  expect(shown.slice(0, 2)).toEqual(["z-dialog", "button-500"])
  expect(output).toContain(502 - shown.length + " more")
  expect(output).toContain("refracto status --all")
})
