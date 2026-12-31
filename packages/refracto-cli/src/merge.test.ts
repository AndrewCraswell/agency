import path from "node:path"
import { localFolder } from "@better-apps/refracto/adapters/localFolder"
import type { VisualResult } from "@better-apps/refracto/contracts/runRecord"
import { saveCaptures } from "@better-apps/refracto/engine/storySelection"
import { NOTHING_LOADED } from "@better-apps/refracto/fixtures/nothingLoaded"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { hashBytes } from "@better-apps/refracto/hash"
import { readCaptures, writeCaptures } from "@better-apps/refracto/project/capturesFile"
import { startPart } from "@better-apps/refracto/project/partFiles"
import { sliceRun } from "@better-apps/refracto/slicedRun"
import { PNG } from "pngjs"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

// Each command starts a new Node process, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 })

const image = hashBytes("image")

const resultFor = (storyId: string, visual: VisualResult) =>
  createResult({
    key: `${storyId}/default`,
    storyId,
    baseline: null,
    outcome: { status: "captured", visual, accessibility: { status: "off" }, content: null }
  })

it("reports the parts as one run, and fails until every part is there", async () => {
  const button = resultFor("button", { status: "unchanged", image, unstable: false })
  const card = resultFor("card", { status: "new", image, previous: null })
  const project = await createRunProject()
  const dataDir = path.join(project.directory, ".refracto")

  const savePart = async (index: number, result: typeof button) => {
    const part = await startPart(dataDir, { index, count: 2 }, localFolder(path.join(dataDir, "images")))
    await part.save(sliceRun(createRun([result])), [button.key, card.key], null)
  }

  await savePart(1, button)
  const incomplete = await project.refracto("ci", "merge")

  expect(incomplete.code).toBe(2)
  expect(incomplete.output).toContain("missing: 2")
  expect(await project.loadLatestRun()).toBeNull()

  await savePart(2, card)
  const complete = await project.refracto("ci", "merge")

  expect(complete.code).toBe(1)
  expect(complete.output).toContain("2 results: 1 unchanged, 1 new.")
  expect((await project.loadLatestRun())?.results.map(({ storyId }) => storyId)).toEqual(["button", "card"])
})

it("saves a run from another version of Refracto without the fields that only that version knows", async () => {
  const newField = { fromNewerVersion: "x" }
  const button = { ...resultFor("button", { status: "unchanged", image, unstable: false }), ...newField }
  const project = await createRunProject()
  const dataDir = path.join(project.directory, ".refracto")
  const part = await startPart(dataDir, { index: 1, count: 1 }, localFolder(path.join(dataDir, "images")))
  await part.save(sliceRun({ ...createRun([button]), ...newField }), [button.key], null)

  expect((await project.refracto("ci", "merge")).code).toBe(0)

  const saved = await project.loadLatestRun()

  expect(saved?.results.map(({ key }) => key)).toEqual([button.key])
  expect(JSON.stringify(saved)).not.toContain("fromNewerVersion")
})

it("keeps what was captured for later runs, but not on a person's computer", async () => {
  const button = resultFor("button", { status: "unchanged", image, unstable: false })
  const project = await createRunProject()
  const dataDir = path.join(project.directory, ".refracto")
  const run = createRun([button])

  const captures = saveCaptures({
    tables: { stories: new Map(), requestedFiles: new Map(), externalAnswers: new Map() },
    run,
    conditions: { settings: "settings", environment: run.environment, rendererId: "image-1" },
    fingerprints: {
      stories: new Map([["button", hashBytes("button")]]),
      shared: "",
      covers: () => true,
      expects: () => true
    },
    requestedFiles: new Map(),
    traces: new Map([[button.key, NOTHING_LOADED]])
  })

  const mergeOnePart = async () => {
    const part = await startPart(dataDir, { index: 1, count: 1 }, localFolder(path.join(dataDir, "images")))
    await part.save(sliceRun(run), [button.key], captures)

    return project.refracto("ci", "merge")
  }

  vi.stubEnv("GITHUB_ACTIONS", undefined)
  onTestFinished(() => void vi.unstubAllEnvs())

  expect((await mergeOnePart()).code).toBe(0)
  expect(
    await readCaptures(dataDir, { stories: new Map(), externalAnswers: new Map(), requestedFiles: new Map() })
  ).toBeNull()

  vi.stubEnv("GITHUB_ACTIONS", "true")
  vi.stubEnv("GITHUB_REF_NAME", "main")
  vi.stubEnv("GITHUB_SHA", "def")
  vi.stubEnv("GITHUB_EVENT_NAME", "push")
  vi.stubEnv("GITHUB_STEP_SUMMARY", path.join(project.directory, "summary.md"))
  vi.stubEnv("GITHUB_OUTPUT", path.join(project.directory, "output"))

  expect((await mergeOnePart()).code).toBe(0)
  expect(
    await readCaptures(dataDir, { stories: new Map(), externalAnswers: new Map(), requestedFiles: new Map() })
  ).toEqual(captures)

  // What another version found out about a story could be the reason to capture it again.
  await writeCaptures(dataDir, Object.assign({ fromNewerVersion: "x" }, captures))

  expect(
    await readCaptures(dataDir, { stories: new Map(), externalAnswers: new Map(), requestedFiles: new Map() })
  ).toBeNull()
})

it("saves the size of each picture with the run, so that the review doesn't read them all", async () => {
  const png = PNG.sync.write(new PNG({ width: 12, height: 8 }))
  const button = resultFor("button", { status: "new", image: hashBytes(png), previous: null })
  const project = await createRunProject()
  const dataDir = path.join(project.directory, ".refracto")
  const part = await startPart(dataDir, { index: 1, count: 1 }, localFolder(path.join(project.directory, "elsewhere")))
  await part.blobs.write(hashBytes(png), png)
  await part.save(sliceRun(createRun([button])), [button.key], null)

  expect((await project.refracto("ci", "merge")).code).toBe(1)
  expect((await project.loadLatestRun())?.pictureSizes).toEqual({ [hashBytes(png)]: [12, 8] })
})

it.each(["0/4", "5/4", "2", "1/0"])("refuses to capture part %s", async (part) => {
  const project = await createRunProject()
  const { code, output } = await project.refracto("run", "--part", part)

  expect(code).toBe(2)
  expect(output).toContain("such as 2/4")
})

it("finishes writing the JSON report before removing the parts it reads", async () => {
  const project = await createRunProject()
  const dataDir = path.join(project.directory, ".refracto")
  const part = await startPart(dataDir, { index: 1, count: 1 }, localFolder(path.join(dataDir, "images")))

  const failure = createResult({
    baseline: null,
    outcome: {
      status: "failed",
      reason: "play",
      message: "Missing submit button",
      image: null,
      content: null,
      isKnown: false
    }
  })

  await part.save(sliceRun(createRun([failure])), [failure.key], null)
  const { code, output } = await project.refracto("ci", "merge", "--json")
  expect(code).toBe(1)
  expect(output).toContain('"id": "button--primary"')
  expect(output).toContain('"error": "Missing submit button"')
})
