import { describe, expect, it } from "vite-plus/test"
import { localFiles } from "../adapters/localFiles.ts"
import { imagesIn } from "../adapters/objectStorage.ts"
import type { BaselineManifest } from "../contracts/baselines.ts"
import type { StoryOutcome, StoryResult } from "../contracts/runRecord.ts"
import type { StoryFingerprints } from "../contracts/storyFingerprints.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { planCaptures } from "./capturePlan.ts"
import {
  reuseChecks,
  hashFile,
  joinSavedCaptures,
  saveCaptures,
  selectStories,
  takeOverResult,
  type SavedCaptures
} from "./storySelection.ts"
import { createTraceLog, type StoryTrace } from "./storyTrace.ts"

const { environment, modes } = createRun([])

it("checks for stored images by hash without downloading them", async () => {
  const objects = memoryObjects()

  const blobs = imagesIn({
    ...objects,
    read: async () => {
      throw new Error("Unexpected download")
    }
  })

  const scope = { environment, project: "shop", branch: "buttons", commit: "abc" }
  const checks = reuseChecks(blobs, localFiles(), scope, [], null)
  await blobs.write("stored", new Uint8Array([1]))
  expect(await checks.hasImage("stored")).toBe(true)
  expect(await checks.hasImage("evicted")).toBe(false)
})

const conditions = { settings: "settings", environment, rendererId: "image-1" }
const bytes = (text: string) => new TextEncoder().encode(text)

const fingerprintsOf = (stories: Record<string, string>): StoryFingerprints => ({
  shared: "shared",
  stories: new Map(Object.entries(stories)),
  covers: (file) => file === "iframe.html",
  expects: () => true
})

const resultOf = (storyId: string, changes: Partial<Extract<StoryOutcome, { status: "captured" }>> = {}): StoryResult =>
  createResult({
    key: `${storyId}/default`,
    storyId,
    outcome: {
      status: "captured",
      visual: { status: "unchanged", image: `image-of-${storyId}`, unstable: false },
      accessibility: { status: "off" },
      content: null,
      ...changes
    }
  })

const manifestOf = (images: Record<string, string>): BaselineManifest => ({
  environment,
  createdAt: "2026-01-01T00:00:00.000Z",
  entries: Object.fromEntries(
    Object.entries(images).map(([storyId, image]) => [`${storyId}/default`, { image, violations: {} }])
  )
})

const planOf = (...ids: string[]) =>
  planCaptures(
    ids.map((id) => ({ id, title: id, name: id, file: null, hasTest: false })),
    modes
  )

type SiteFiles = Record<string, string>

const site = { "logo.svg": "logo" }

const font = { url: "https://fonts.example/a.woff2", request: { "user-agent": "Chrome" }, hash: "font" }

/** One story loads a font from another host, and another story gets no answer from it. */
function traceStories(results: readonly StoryResult[]): Map<string, StoryTrace> {
  const log = createTraceLog()
  log.addExternalRequest("online/default", "fonts.example")([font])
  log.addExternalRequest("lost/default", "fonts.example")

  return new Map(results.map(({ key }) => [key, log.read(key)]))
}

function save(results: readonly StoryResult[], stories: Record<string, string>, since?: SavedCaptures): SavedCaptures {
  const requestedFiles = new Map([
    ["iframe.html", bytes("page")],
    ["logo.svg", bytes("logo")],
    ["missing.svg", null]
  ])

  const saved = saveCaptures({
    tables: { stories: new Map(), requestedFiles: new Map(), externalAnswers: new Map() },
    run: { ...createRun(results), commit: "abc" },
    since,
    conditions,
    fingerprints: fingerprintsOf(stories),
    requestedFiles: new Map([...requestedFiles].map(([file, bytes]) => [file, hashFile(bytes)])),
    traces: traceStories(results)
  })

  return saved!
}

const before = { button: "b1", card: "c1" }
const saved = save([resultOf("button"), resultOf("card")], before)
const approved = manifestOf({ button: "image-of-button", card: "image-of-card" })

type SelectOptions = Parameters<typeof selectStories>[0]

const unreadable = { fingerprints: null, reason: "the files have numbers" }

type SelectChanges = Partial<SelectOptions> & { files?: Record<string, string> }

const idsOf = (stories: readonly { storyId: string }[] = []) => stories.map(({ storyId }) => storyId)

/** Selects without waiting for other websites. */
function startSelecting(changes: SelectChanges = {}) {
  const { files: overrides, ...options } = changes
  const files: SiteFiles = overrides ?? site

  return selectStories({
    plan: planOf("button", "card"),
    modes,
    since: saved,
    conditions,
    fingerprintResult: { fingerprints: fingerprintsOf(before) },
    manifest: approved,
    hasImage: async () => true,
    readFile: async (file) => (Object.hasOwn(files, file) ? bytes(files[file]!) : null),
    askAgain: async () => null,
    ...options
  })
}

async function select(changes?: SelectChanges) {
  const { reason, rest, toCapture, unaffected } = await startSelecting(changes)
  const later = await rest

  return {
    captured: [...idsOf(toCapture), ...idsOf(later?.toCapture)],
    left: [...idsOf(unaffected), ...idsOf(later?.unaffected)],
    reason
  }
}

describe("selectStories", () => {
  it("captures changed and new stories, and leaves out the rest", async () => {
    const stories = { button: "b1", card: "c2", dialog: "d1" }

    const selection = await select({
      plan: planOf("button", "card", "dialog"),
      fingerprintResult: { fingerprints: fingerprintsOf(stories) }
    })

    expect(selection).toEqual({ captured: ["card", "dialog"], left: ["button"], reason: null })
  })

  it("captures a story whose approved image isn't the one from the earlier run", async () => {
    const manifest = manifestOf({ button: "another-image", card: "image-of-card" })

    expect(await select({ manifest })).toMatchObject({ captured: ["button"], left: ["card"] })
    expect(await select({ manifest: null })).toMatchObject({ captured: ["button", "card"], left: [] })
  })

  it("rebuilds a missing approved image even with a matching capture manifest", async () => {
    expect(await select({ hasImage: async (hash) => hash !== "image-of-button" })).toMatchObject({
      captured: ["button"],
      left: ["card"]
    })
  })

  it("rebuilds a missing comparison image when the original image is still present", async () => {
    const ignored = { image: "masked", areas: [] }
    const since = save([resultOf("card", { ignored })], before)
    const manifest = manifestOf({ card: "image-of-card" })
    const entries = { "card/default": { ...manifest.entries["card/default"]!, ignored } }
    const options = { plan: planOf("card"), since, manifest: { ...manifest, entries } }

    expect(await select(options)).toMatchObject({ left: ["card"] })
    expect(await select({ ...options, hasImage: async (hash) => hash !== "masked" })).toMatchObject({
      captured: ["card"]
    })
  })

  it("reuses a stable change only while its baseline and image are available", async () => {
    const visual = {
      status: "changed",
      image: "after",
      baseline: "image-of-card",
      unstable: false,
      comparison: {
        status: "different",
        differentPixels: 1,
        totalPixels: 2,
        sizeChanged: false,
        areas: []
      }
    } as const

    const since = save([resultOf("button"), resultOf("card", { visual })], before)
    const hasImage = async (hash: string) => hash !== "diff"
    expect(await select({ since, hasImage })).toMatchObject({ captured: [] })
    expect(await select({ since, hasImage: async (hash) => hash !== "after" })).toMatchObject({ captured: ["card"] })
    expect(
      await select({ since, hasImage, manifest: manifestOf({ button: "image-of-button", card: "other" }) })
    ).toMatchObject({ captured: ["card"] })
  })

  it("retains new status and recaptures if there is an older baseline", async () => {
    const since = save(
      [resultOf("card", { visual: { status: "new", image: "after", previous: null, unstable: false } })],
      before
    )

    const options = { since, manifest: null, hasImage: async () => true }
    expect(await select({ ...options, hasPrevious: async () => false })).toMatchObject({ left: ["card"] })
    expect(await select({ ...options, hasPrevious: async () => true })).toMatchObject({ left: [] })
  })

  it("captures a flaky story every time", async () => {
    const entry = approved.entries["button/default"]!

    const manifest = {
      ...approved,
      entries: { ...approved.entries, "button/default": { ...entry, flaky: true as const } }
    }

    expect(await select({ manifest })).toMatchObject({ captured: ["button"], left: ["card"] })
  })

  it("leaves out a story that loads from another host only while it sends the same", async () => {
    const stories = { button: "b1", online: "o1" }
    const asked: unknown[] = []

    const selectAgain = (sent: string | null) =>
      select({
        plan: planOf("button", "online"),
        since: save([resultOf("button"), resultOf("online")], stories),
        fingerprintResult: { fingerprints: fingerprintsOf(stories) },
        manifest: manifestOf({ button: "image-of-button", online: "image-of-online" }),
        askAgain: async (answer) => {
          asked.push(answer)

          return sent
        }
      })

    expect(await selectAgain("font")).toEqual({ captured: [], left: ["button", "online"], reason: null })
    expect(await selectAgain("new font")).toEqual({ captured: ["online"], left: ["button"], reason: null })
    expect(await selectAgain(null)).toEqual({ captured: ["online"], left: ["button"], reason: null })
    expect(asked).toEqual(Array.from({ length: 3 }, () => font))
  })

  it("knows what surely changed before another host answers", async () => {
    const answer = Promise.withResolvers<string>()

    const { rest, toCapture, unaffected } = await startSelecting({
      plan: planOf("button", "card", "online"),
      since: save([resultOf("button"), resultOf("card"), resultOf("online")], { ...before, online: "o1" }),
      fingerprintResult: { fingerprints: fingerprintsOf({ ...before, card: "c2", online: "o1" }) },
      manifest: manifestOf({ button: "image-of-button", card: "image-of-card", online: "image-of-online" }),
      askAgain: () => answer.promise
    })

    expect([toCapture, unaffected].map(idsOf)).toEqual([["card"], ["button"]])
    answer.resolve("new font")
    expect(idsOf((await rest)?.toCapture)).toEqual(["online"])
  })

  it.each([
    { viewport: { width: 1400, height: 800 } },
    { colorScheme: "dark" },
    { globals: { locale: "fr" } },
    { accessibility: false }
  ] as const)("captures a mode again after changing %o", async (change) => {
    const changed = { default: { ...modes.default!, ...change } }

    expect(await select({ modes: changed })).toMatchObject({ captured: ["button", "card"] })
  })

  it("only reuses a reverted PR capture while its original inputs and baseline still match", async () => {
    const updated = resultOf("card", { visual: { status: "unchanged", image: "second", unstable: false } })
    const since = save([updated], { card: "c2" }, saved)
    const plan = planOf("card")

    expect(await select({ since, plan })).toMatchObject({ left: ["card"] })
    expect(await select({ since, plan, manifest: manifestOf({ card: "second" }) })).toMatchObject({
      captured: ["card"]
    })
    expect(await select({ since, plan, files: { "logo.svg": "different" } })).toMatchObject({ captured: ["card"] })
    expect(await select({ since, plan, conditions: { ...conditions, rendererId: "other" } })).toMatchObject({
      captured: ["card"]
    })
  })

  it("never reuses an old revision that depended on a remote answer", async () => {
    const first = save([resultOf("online")], { online: "first" })
    const since = save([resultOf("online")], { online: "second" }, first)

    expect(
      await select({
        since,
        plan: planOf("online"),
        manifest: manifestOf({ online: "image-of-online" }),
        fingerprintResult: { fingerprints: fingerprintsOf({ online: "first" }) },
        askAgain: async () => "font"
      })
    ).toMatchObject({ captured: ["online"] })
  })

  it.each<[string, Parameters<typeof select>[0], string]>([
    ["there is no earlier run", { since: null }, "no earlier run"],
    ["the build can't be read", { fingerprintResult: unreadable }, "the files have numbers"],
    ["no build could be read so far", { fingerprintResult: unreadable, since: null }, "the files have numbers"],
    [
      "a file that every story loads changed",
      { fingerprintResult: { fingerprints: { ...fingerprintsOf(before), shared: "another" } } },
      "all of them load"
    ],
    ["Refracto changed", { conditions: { ...conditions, settings: "others" } }, "settings changed"],
    ["the container's image changed", { conditions: { ...conditions, rendererId: "image-2" } }, "browser"],
    ["the runner can't say what draws", { conditions: { ...conditions, rendererId: null } }, "only a container"],
    [
      "the browser draws differently",
      { conditions: { ...conditions, environment: { ...environment, id: "windows-b" } } },
      "browser"
    ],
    ["a file that a story asked for changed", { files: { "logo.svg": "new logo" } }, "logo.svg changed"],
    ["a file that a story asked for is gone", { files: {} }, "logo.svg changed"],
    ["a file that was missing is there now", { files: { ...site, "missing.svg": "" } }, "missing.svg changed"]
  ])("captures everything when %s", async (_name, changes, reason) => {
    const selection = await select(changes)

    expect(selection).toMatchObject({ captured: ["button", "card"], left: [] })
    expect(selection.reason).toContain(reason)
  })
})

describe("saveCaptures", () => {
  it("leaves out every story whose next capture could differ by itself", () => {
    const outcome = (status: StoryOutcome) => ({ ...resultOf("failed"), outcome: status })

    const { stories } = save(
      [
        resultOf("stable"),
        resultOf("lost"),
        resultOf("unstable", { visual: { status: "unchanged", image: "a", unstable: true } }),
        resultOf("unchecked", { accessibility: { status: "failed", message: "axe stopped" } }),
        outcome({ status: "failed", reason: "play", message: "No button", image: "a", content: null })
      ],
      { stable: "1", lost: "2", unstable: "3", unchecked: "4", failed: "5" }
    )

    expect([...stories.keys()]).toEqual(["stable/default"])
  })

  it("leaves out every story when nobody knows who asked for a script", () => {
    const saveWith = (seenFiles: readonly string[]) => {
      const results = [resultOf("button"), resultOf("card")]
      const traces = traceStories(results)
      traces.set("card/default", { ...traces.get("card/default")!, files: seenFiles })

      const saved = saveCaptures({
        tables: { stories: new Map(), requestedFiles: new Map(), externalAnswers: new Map() },
        run: createRun(results),
        conditions,
        fingerprints: { ...fingerprintsOf(before), expects: (_storyId, file) => file !== "worker.js" },
        requestedFiles: new Map([["worker.js", hashFile(bytes("work()"))]]),
        traces
      })

      return [...saved!.stories.keys()]
    }

    expect(saveWith(["worker.js"])).toEqual(["button/default"])
    expect(saveWith([])).toEqual([])
  })

  it("keeps nothing when a later run couldn't be certain", () => {
    const options = {
      run: createRun([]),
      requestedFiles: new Map(),
      traces: traceStories([])
    }

    expect(
      saveCaptures({
        tables: { stories: new Map(), requestedFiles: new Map(), externalAnswers: new Map() },
        ...options,
        conditions,
        fingerprints: null
      })
    ).toBeNull()
    expect(
      saveCaptures({
        tables: { stories: new Map(), requestedFiles: new Map(), externalAnswers: new Map() },
        ...options,
        conditions: { ...conditions, rendererId: null },
        fingerprints: fingerprintsOf({})
      })
    ).toBeNull()
  })
})

it("takes over a result with the violations that count as new today", () => {
  const violations = [{ ...contrast, isNew: true }]

  const captures = save(
    [resultOf("button", { accessibility: { status: "checked", reused: false, strict: false, violations } })],
    before
  )

  const [story] = planOf("button")
  const known = { baseline: null, previous: null, knownFailure: null, isFlaky: false }

  const take = (acceptedViolations: Record<string, number>) =>
    takeOverResult(story!, captures, { ...known, acceptedViolations })

  expect(take({})).toMatchObject({
    unchangedSince: "abc",
    outcome: {
      visual: { status: "unchanged", image: "image-of-button" },
      accessibility: { reused: true, violations: [{ rule: "color-contrast", isNew: true }] }
    }
  })
  expect(take({ "color-contrast": 2 })).toMatchObject({
    outcome: { accessibility: { violations: [{ isNew: false }] } }
  })
})

describe("joinSavedCaptures", () => {
  const button = save([resultOf("button"), resultOf("online")], { ...before, online: "online" })

  const card = {
    ...save([resultOf("card")], before),
    requestedFiles: new Map([["photo.png", "hash"]]),
    externalAnswers: new Map()
  }

  it("keeps the stories and files of every machine", () => {
    const joined = joinSavedCaptures([button, card])

    expect(Array.from(joined!.stories.entries(), ([key]) => key)).toEqual([
      "button/default",
      "online/default",
      "card/default"
    ])
    expect(Array.from(joined!.requestedFiles.entries(), ([file]) => file)).toEqual([
      "logo.svg",
      "missing.svg",
      "photo.png"
    ])
    expect(Array.from(joined!.externalAnswers.entries(), ([, answer]) => answer)).toEqual([font])
  })

  it("keeps nothing when a machine kept nothing, or used another image", () => {
    expect(joinSavedCaptures([button, null])).toBeNull()
    expect(joinSavedCaptures([button, { ...card, rendererId: "image-2" }])).toBeNull()
    expect(joinSavedCaptures([])).toBeNull()
  })
})

it("keeps late answers with their original story and releases finished traces", () => {
  const traces = new Map<string, StoryTrace>()
  const log = createTraceLog((key, trace) => traces.set(key, trace))
  const answer = log.addExternalRequest("online", "fonts.example")
  log.addFile("online", "button.js")
  log.finish("online")
  log.addFile("other", "card.js")
  answer([font])
  log.finish("other")
  expect(log.read("online").files).toEqual([])
  log.addExternalRequest("lost", "fonts.example")
  log.finish("lost")
  log.flush()
  expect(traces.get("online")?.files).toEqual(["button.js"])
  expect(Object.values(traces.get("online")?.externalAnswers ?? {})).toEqual([font])
  expect(traces.get("other")?.files).toEqual(["card.js"])
  expect(traces.get("lost")?.externalAnswers).toBeNull()
})
