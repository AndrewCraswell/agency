import { expect, it, vi } from "vite-plus/test"
import { collect } from "../collect.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { saveReview, type ReviewDecision } from "../engine/decisions.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { memoryRecords } from "../fixtures/memoryRecords.ts"
import { capturedOutcome, contrast, createResult, createRun } from "../fixtures/results.ts"
import type { ComponentLine, FirstComponentLine } from "../review/local/storyLine.ts"
import { changeSlices, joinRun, naming } from "../slicedRun.ts"
import { NO_TALLY } from "../storyTally.ts"
import { runsIn } from "./objectStorage.ts"
import { pagesIn, type PageRef } from "./pageTree.ts"
import type { LinePage, SavedRun } from "./savedRun.ts"

const MODES = ["dark", "light"]
const name = (index: number) => `part-${String(index).padStart(4, "0")}`

/** Components with five stories in two modes each, in the order of their keys. */
function createResults(components: readonly string[], isChanged: (storyId: string) => boolean = () => false) {
  return components.flatMap((component) =>
    ["a", "b", "c", "d", "e"].flatMap((story) =>
      MODES.map((mode): StoryResult => {
        const storyId = `${component}--${story}`
        const image = `${storyId}-${mode}`

        return createResult({
          key: `${storyId}/${mode}`,
          storyId,
          mode,
          durationMs: Math.round(Math.random() * 1000),
          baseline: { image, violations: {} },
          outcome: {
            status: "captured",
            content: null,
            accessibility: { status: "checked", reused: false, strict: false, violations: [] },
            visual: isChanged(storyId)
              ? {
                  status: "changed",
                  image: `new-${image}`,
                  baseline: image,
                  comparison: { status: "unavailable" },
                  unstable: false
                }
              : { status: "unchanged", image, unstable: false }
          }
        })
      })
    )
  )
}

const components = Array.from({ length: 300 }, (_, index) => name(index))

const createLargeRun = (results: readonly StoryResult[], id = "2026-01-01"): RunRecord => ({
  ...createRun(results),
  id,
  missingPictures: ["part-0007--c-dark"],
  pictureSizes: Object.fromEntries(results.map(({ key }, index) => [key.replace("/", "-"), [index, 10]] as const))
})

/** Counts the pages that a store reads and writes. */
function watchPages(objects: ReturnType<typeof memoryObjects>) {
  const calls = { read: vi.spyOn(objects, "read"), write: vi.spyOn(objects, "write") }

  const count = (kind: keyof typeof calls) =>
    calls[kind].mock.calls.filter(([key]) => key.startsWith("run-slices/")).length

  return {
    count,
    clear: () => Object.values(calls).forEach((call) => call.mockClear())
  }
}

const decide = (run: SlicedRun, storyId: string) =>
  changeSlices(naming(run, [storyId]), (slice) =>
    slice.results.some((result) => result.storyId === storyId)
      ? {
          ...slice,
          results: slice.results.map((result) =>
            result.storyId === storyId ? { ...result, decisions: { ...result.decisions, image: "accepted" } } : result
          )
        }
      : slice
  )

it("returns a large run as it was saved, one page after the other", async () => {
  const runs = runsIn(memoryObjects())
  const run = createLargeRun(createResults(components, (storyId) => storyId.endsWith("--c")))
  await runs.saveRun(run)

  const opened = (await runs.openRun(run.id))!
  const slices = await collect(opened.saved.read())

  expect(await joinRun(opened)).toEqual(run)
  expect(slices.length).toBeGreaterThan(5)
  expect(Math.max(...slices.map(({ results }) => results.length))).toBeLessThanOrEqual(1000)
  // Every slice only has the sizes of its own pictures.
  expect(slices.every(({ pictureSizes, results }) => Object.keys(pictureSizes!).length === results.length)).toBe(true)
})

it("finds the stories of one component without reading the other pages", async () => {
  const objects = memoryObjects()
  const runs = runsIn(objects)
  await runs.saveRun(createLargeRun(createResults(components, (storyId) => storyId.endsWith("--c"))))
  const { count } = watchPages(objects)

  const opened = (await runs.openRun())!
  const found = (await collect(opened.saved.read("part-0150--"))).flatMap(({ results }) => results)
  const own = found.filter(({ storyId }) => storyId.startsWith("part-0150--"))

  expect(own.map(({ key }) => key)).toEqual(createResults(["part-0150"]).map(({ key }) => key))
  // An index and a page of each list at most.
  expect(count("read")).toBeLessThanOrEqual(4)
})

it("keeps stories in the order of their keys, also when one name is the start of another one", async () => {
  const runs = runsIn(memoryObjects())
  const results = createResults(["card", "card-group"], (storyId) => storyId.startsWith("card--"))

  const extended = results.map((result) =>
    result.storyId === "card--b" ? { ...result, storyId: "card--a-b", key: `card--a-b/${result.mode}` } : result
  )

  const run = createLargeRun(extended.toSorted((a, b) => (a.key < b.key ? -1 : 1)))
  await runs.saveRun({ ...run, results: run.results.toReversed() })

  expect((await runs.loadRun())?.results).toEqual(run.results)
})

it("shares the pages of settled stories between runs, whatever changed elsewhere", async () => {
  const objects = memoryObjects()
  const runs = runsIn(objects)
  await runs.saveRun(createLargeRun(createResults(components)))
  const { clear, count } = watchPages(objects)

  // Another run takes a different time for each story.
  await runs.saveRun({
    ...createLargeRun(createResults(components), "2026-01-02"),
    pictureSizes: {},
    missingPictures: []
  })
  const withoutSizes = count("write")
  clear()
  await runs.saveRun({
    ...createLargeRun(
      createResults(["new-one", ...components], (storyId) => storyId === "part-0100--b"),
      "2026-01-03"
    ),
    pictureSizes: {},
    missingPictures: []
  })

  expect(withoutSizes).toBeGreaterThan(5)
  // The new component, the page that lost a story, the page of changes, that of its line, the examples, and the index.
  expect(count("write")).toBeLessThanOrEqual(6)
})

it("reads and writes only the pages that a decision is about", async () => {
  const objects = memoryObjects()
  const runs = runsIn(objects)
  const run = createLargeRun(createResults(components, (storyId) => storyId === "part-0100--b"))
  await runs.saveRun(run)
  const { clear, count } = watchPages(objects)

  await runs.updateRun(run.id, async (latest) => decide(latest, "part-0100--b"))

  expect(count("read")).toBeLessThanOrEqual(2)
  // The page with the story, and the one with its line.
  expect(count("write")).toBe(2)

  clear()

  // Nothing had changed in this story, so the change has to name it.
  await runs.updateRun(run.id, async (latest) =>
    changeSlices(naming(latest, ["part-0200--a"]), (slice) => ({
      ...slice,
      results: slice.results.map((result) =>
        result.storyId === "part-0200--a" ? { ...result, isFlaky: true } : result
      )
    }))
  )

  expect(count("write")).toBeLessThanOrEqual(3)

  const { results } = (await runs.loadRun(run.id))!

  expect(results.flatMap(({ isFlaky, key }) => (isFlaky ? [key] : []))).toEqual([
    "part-0200--a/dark",
    "part-0200--a/light"
  ])
  expect(results.flatMap(({ decisions, key }) => (decisions.image ? [key] : []))).toEqual([
    "part-0100--b/dark",
    "part-0100--b/light"
  ])
})

it("keeps the stories of a component together when a decision is about settled ones, too", async () => {
  const runs = runsIn(memoryObjects())
  const results = createResults(components, (storyId) => storyId.endsWith("--c"))
  await runs.saveRun(createLargeRun(results))

  const { saved } = (await runs.openRun())!
  const named = new Set(["part-0003--a", "part-0003--e", "part-0250--b"])
  const keys = (await collect(saved.readStories(named))).flatMap((slice) => slice.results.map(({ key }) => key))

  expect(keys).toEqual(keys.toSorted())
  expect(keys.filter((key) => key.startsWith("part-0003--"))).toEqual(
    createResults(["part-0003"]).map(({ key }) => key)
  )
})

it("keeps what each person decided with the results that it is about", async () => {
  const runs = runsIn(memoryObjects())
  const results = createResults(components, (storyId) => storyId.endsWith("--c"))
  const own = { image: "accepted" } as const
  const answer = { reviewer: null, submittedAt: "2026-01-01T00:00:00Z", note: "", verdict: null } as const

  const run: RunRecord = {
    ...createLargeRun(results),
    answers: [
      { ...answer, personId: "ada", decisions: { "part-0003--c/dark": own, "part-0290--c/light": own } },
      { ...answer, personId: "kim", decisions: {} }
    ],
    beforeReview: {
      review: null,
      personId: "ada",
      results: { "part-0290--c/light": { decisions: { image: null, violations: null } } },
      answer: { ...answer, personId: "ada", decisions: { "part-0003--c/dark": own } },
      unowned: { "part-0003--c/light": ["image"] }
    }
  }

  await runs.saveRun(run)

  expect(await runs.loadRun(run.id)).toEqual(run)

  const later = await runs.updateRun(run.id, async (latest) =>
    changeSlices(latest, ({ answers, beforeReview: _, ...slice }) => ({ ...slice, answers: answers!.slice(1) }))
  )

  const { beforeReview: _, ...rest } = run

  expect(await joinRun(later)).toEqual({ ...rest, answers: [run.answers![1]] })
  expect(await runs.loadRun(run.id)).toEqual({ ...rest, answers: [run.answers![1]] })
})

it("starts a decision again when someone else was faster, and loses neither", async () => {
  const runs = runsIn(memoryObjects())
  const run = createLargeRun(createResults(components, (storyId) => storyId.endsWith("--c")))
  await runs.saveRun(run)
  const stories = ["part-0001--c", "part-0002--c", "part-0299--c"]

  await Promise.all(stories.map((storyId) => runs.updateRun(run.id, async (latest) => decide(latest, storyId))))

  const accepted = (await runs.loadRun(run.id))!.results.filter(({ decisions }) => decisions.image === "accepted")

  expect([...new Set(accepted.map(({ storyId }) => storyId))]).toEqual(stories)
})

/** Reads what the run's own file says, and the pages of one of its lists. */
async function readSaved(objects: ReturnType<typeof memoryObjects>) {
  const [file] = await objects.list("run-records/", 1)
  const saved: SavedRun = JSON.parse(new TextDecoder().decode((await objects.read(file!.key))!.bytes))
  const pages = pagesIn(objects)

  const readList = async <Page>(root: PageRef | null | undefined) =>
    Promise.all((await collect(pages.list(root ?? null))).map(({ hash }) => pages.read<Page>(hash)))

  return { saved, readList }
}

it("saves a short line for each changed story, in the order of the results", async () => {
  const objects = memoryObjects()
  const changed = new Set(["part-0299--e", "part-0002--b"])
  await runsIn(objects).saveRun(createLargeRun(createResults(components, (id) => changed.has(id))))
  const { readList, saved } = await readSaved(objects)
  const lines = (await readList<LinePage>(saved.lines)).flatMap((page) => page.lines)

  expect(lines.map(({ id }) => id)).toEqual(["part-0002--b", "part-0299--e"])
  expect(lines[0]).toMatchObject({ picture: { image: "new-part-0002--b-dark", mode: "dark" } })
  expect(lines[0]?.shots.map(([mode]) => mode)).toEqual(MODES)
  // It isn't anyone's first run, and it took every picture itself.
  expect(saved).toMatchObject({ firstComponents: null, notCaptured: null })
})

it("counts the results and stories of each kind", async () => {
  const objects = memoryObjects()
  const runs = runsIn(objects)
  const run = createLargeRun(createResults(components, (id) => id.endsWith("--a")))
  await runs.saveRun(run)
  await runs.updateRun(run.id, async (latest) => decide(latest, "part-0100--a"))
  const { saved } = await readSaved(objects)

  const count = (root: PageRef | null, decision: string | null) => {
    const { kinds, stories } = root?.tally ?? NO_TALLY

    return stories
      .filter(([[first]]) => (kinds[first!]?.decisions?.image ?? null) === decision)
      .reduce((sum, [, , found]) => sum + found, 0)
  }

  expect(count(saved.changes, "accepted")).toBe(1)
  expect(count(saved.changes, null)).toBe(299)
  expect(count(saved.settled, null)).toBe(1200)
  expect(saved.lines?.tally).toEqual(saved.changes?.tally)
})

it("lists the components of a project's first pictures by name", async () => {
  const objects = memoryObjects()

  const results = ["zebra", "Apple", "mango"].flatMap((title) =>
    ["a", "b"].map((story) => {
      const storyId = `${title.toLowerCase()}--${story}`

      return createResult({
        key: `${storyId}/light`,
        storyId,
        title,
        name: story,
        mode: "light",
        baseline: null,
        outcome:
          storyId === "mango--a"
            ? { status: "failed", reason: "render", message: "No", image: null, content: null }
            : {
                status: "captured",
                content: null,
                visual: { status: "new", image: storyId, previous: null },
                accessibility: { status: "off" }
              }
      })
    })
  )

  await runsIn(objects).saveRun({ ...createRun(results), id: "2026-01-01" })
  const { readList, saved } = await readSaved(objects)
  const found = (await readList<FirstComponentLine[]>(saved.firstComponents?.pages)).flat()

  expect(saved.firstComponents?.count).toBe(3)
  expect(found.map(({ name: component, stories }) => [component, stories])).toEqual([
    ["Apple", 2],
    ["mango", 2],
    ["zebra", 2]
  ])
  // The first story failed, so the next one stands for the component.
  expect(found[1]).toMatchObject({ storyId: "mango--b", picture: { image: "mango--b" } })
})

it("lists the components that weren't captured again", async () => {
  const objects = memoryObjects()

  const results = createResults(["card", "badge"]).map((result) =>
    result.storyId.startsWith("card") ? { ...result, title: "Card", unchangedSince: "abc1234" } : result
  )

  await runsIn(objects).saveRun({ ...createRun(results), id: "2026-01-01" })
  const { readList, saved } = await readSaved(objects)

  expect(saved.notCaptured).toMatchObject({ since: "abc1234", count: 1 })
  expect((await readList<ComponentLine[]>(saved.notCaptured?.pages)).flat()).toEqual([
    { id: "card", name: "Card", stories: 5 }
  ])
})

/** Every story has a new picture and two new issues. */
function createWithIssues(count: number): RunRecord {
  const violations = [contrast, { ...contrast, rule: "label" }].map((violation) => ({ ...violation, isNew: true }))

  const stories = createResults(
    Array.from({ length: count / 5 }, (_, index) => name(index)),
    () => true
  )

  const results = stories.map((result) => {
    const outcome = capturedOutcome(result)

    return {
      ...result,
      outcome: { ...outcome, accessibility: { status: "checked", reused: false, strict: false, violations } }
    } satisfies StoryResult
  })

  return { ...createRun(results), id: "2026-01-01", branch: "cards" }
}

const ada = { name: "Ada", email: "ada@example.com" }
const review = { reviewer: ada, submittedAt: "2026-01-02T00:00:00.000Z", note: "" }

/** Opens a run for reviews, and says how many bytes its own file has. */
async function openForReview(run: RunRecord) {
  const objects = memoryObjects()
  const records = { ...memoryRecords(), ...runsIn(objects) }
  await records.saveRun(run)

  await records.updateBaselines(
    run,
    run.results.map(({ baseline, key }) => ({ key, from: null, to: baseline }))
  )

  async function measure() {
    const [file] = await objects.list("run-records/", 1)

    return (await objects.read(file!.key))!.bytes.length
  }

  return { objects, records, measure }
}

const ignoreFor = (key: string, reasons: Readonly<Record<string, string>>): ReviewDecision[] => [
  { key, part: "image", decision: "accepted" },
  { key, part: "violations", decision: "accepted", reasons }
]

it("keeps the run's own file small when people give thousands of different reasons", async () => {
  const run = createWithIssues(2000)
  const { measure, objects, records } = await openForReview(run)

  const decisions = run.results.flatMap(({ key }, index) =>
    ignoreFor(key, { "color-contrast": `Reason ${index}`, label: `Another reason ${index}` })
  )

  await saveReview(records, run, decisions, review, run)

  expect(await measure()).toBeLessThan(4000)
  expect((await readSaved(objects)).saved.changes?.tally?.kinds).toHaveLength(1)

  // The reasons themselves are with the results.
  const saved = (await records.loadRun(run.id))!

  expect(saved.results.at(-1)?.ignoreReasons).toEqual({ "color-contrast": "Reason 3999", label: "Another reason 3999" })
})

it("keeps the run's own file small after many reviews", async () => {
  const run = createWithIssues(1000)
  const { measure, records } = await openForReview(run)
  const sizes: number[] = []

  for (const index of Array.from({ length: 12 }, (_, turn) => turn * 160)) {
    const { key } = run.results[index]!
    await saveReview(records, run, ignoreFor(key, { "color-contrast": "Later", label: "Later" }), review, run)
    sizes.push(await measure())
  }

  expect(Math.max(...sizes)).toBeLessThan(6000)
  // The later ones don't add anything.
  expect(Math.abs(sizes.at(-1)! - sizes[5]!)).toBeLessThan(200)
})
