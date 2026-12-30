import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import type { RunStore } from "@better-apps/refracto/contracts/recordStore"
import type { RunRecord, StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { wholeSource } from "@better-apps/refracto/fixtures/wholeSource"
import { briefRun, toApprovedState } from "@better-apps/refracto/review/local/briefRun"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import { describeRunChanges } from "@better-apps/refracto/review/local/describeRunChanges"
import { createPictureFinder } from "@better-apps/refracto/review/local/pictures"
import { expect, it, vi } from "vite-plus/test"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { organizationRecords } from "./organizationRecords.ts"
import { runRows } from "./runRows.ts"

const DAY_MS = 24 * 60 * 60_000

/** A PNG file as far as its size goes. */
const picture = Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 1, 0, 0, 0, 0, 200
])

const contrast: Violation = {
  rule: "color-contrast",
  impact: "serious",
  help: "Elements must have enough contrast",
  helpUrl: "https://example.com/contrast",
  tags: ["wcag2aa", "wcag143"],
  elements: [{ target: "p", html: "<p>", message: "Too faint", box: [1, 1, 20, 20], contrast: null }]
}

const accepted = { image: "accepted", violations: null } as const

function story(storyId: string, isNewIssue: boolean | null, change: Partial<StoryResult> = {}): StoryResult {
  const violations = isNewIssue === null ? [] : [{ ...contrast, isNew: isNewIssue }]

  return createResult({
    key: `${storyId}/default`,
    storyId,
    title: `Parts/${storyId.split("--")[0]}`,
    name: storyId,
    baseline: { image: "old", violations: {} },
    outcome: {
      status: "captured",
      visual: { status: "unchanged", image: "old", unstable: false },
      accessibility: { status: "checked", reused: false, strict: false, violations },
      content: [0, 0, 100, 100]
    },
    ...change
  })
}

function edited(storyId: string, isNewIssue: boolean | null = null, change: Partial<StoryResult> = {}): StoryResult {
  const result = story(storyId, isNewIssue)

  if (result.outcome.status !== "captured") {
    throw new Error("The story has no picture.")
  }

  return {
    ...result,
    outcome: {
      ...result.outcome,
      visual: {
        status: "changed",
        image: `new ${storyId}`,
        baseline: "old",
        comparison: {
          status: "different",
          differentPixels: 5,
          totalPixels: 100,
          sizeChanged: false,
          areas: [[2, 2, 5, 5]],
          diffImage: "difference"
        },
        unstable: false
      }
    },
    ...change
  }
}

const kat = { name: "Kat Larsson", email: "kat@example.com" }
const review = { reviewer: kat, submittedAt: "2026-02-03T10:00:00.000Z", note: "Good" }

/** From the oldest to the newest, three days apart. */
const RUNS: readonly Partial<RunRecord>[] = [
  { branch: "main", results: [story("card--one", false), story("tabs--one", false), story("menu--one", null)] },
  { branch: "master", results: [story("card--one", null)] },
  { branch: "a", results: [edited("card--one", null, { decisions: accepted })], review, author: kat },
  { branch: "b", results: [edited("card--one"), edited("card--two", true), story("list--new", true)] },
  { branch: "b", results: [edited("card--two", true), edited("list--new")], author: kat },
  {
    branch: "main",
    results: [edited("tabs--one", true, { decisions: accepted }), story("card--one", false), story("card--two", null)]
  },
  { branch: "c", results: [edited("menu--one", null, { decisions: accepted, heldApprovals: ["image"] })] },
  { branch: "d", results: [edited("tabs--one", true)], isClosed: true },
  { branch: "e", results: [edited("tabs--one")], onlyStories: ["tabs"] },
  { branch: "f", results: [edited("tabs--one", true)], pullRequest: { number: 7, url: "https://x.y/7", title: "Tabs" } }
]

it("says the same with rows as with whole runs, and reads only the run that shows the project now", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-02-10T00:00:00.000Z") })
  const objects = memoryObjects()
  const files = runsIn(objects)
  const blobs = imagesIn(objects)

  const images = [
    "old",
    "difference",
    ...RUNS.flatMap(({ results = [] }) => results.map(({ storyId }) => `new ${storyId}`))
  ]

  await Promise.all(images.map((image) => blobs.write(image, picture)))

  for (const [index, change] of RUNS.entries()) {
    const startedAt = new Date(Date.UTC(2026, 0, 5) + index * 3 * DAY_MS).toISOString()
    await files.saveRun({ ...createRun([]), id: startedAt.replaceAll(/[:.]/g, "-"), startedAt, ...change })
  }

  const database = await memoryDatabase()
  const organizations = organizationRecords(database)
  await organizations.addOrganization({ id: "contoso", workosId: "org_1", name: "Contoso" })

  const projectId = (await organizations.addProject({
    organizationId: "contoso",
    name: "shop",
    host: "forge.example",
    repositoryId: "1",
    repository: "ada/shop",
    folder: "",
    isOpenToEveryone: true
  }))!

  const { find } = createPictureFinder(blobs)

  const briefs = runRows(database).open({
    projectId,
    files,
    brief: async (run) => ({
      brief: await briefRun(run, find),
      changes: describeRunChanges(toApprovedState(run), find),
      missingPictures: new Set()
    }),
    hasPicture: async () => false
  })

  const openRun = vi.fn<RunStore["openRun"]>((id) => files.openRun(id))
  const openRuns = vi.fn<RunStore["openRuns"]>((limit, filter) => files.openRuns(limit, filter))

  const open = (rows?: typeof briefs) =>
    wholeSource(
      createLocalSource({
        project: "shop",
        projectDir: "/shop",
        configFile: null,
        blobs,
        records: { ...memoryRecords(), ...files, openRun, openRuns },
        briefs: rows,
        readCheckout: async ({ branch, commit }) => ({ branch, commit }),
        me: null,
        findStorybook: async () => ({ state: "missing" })
      })
    )

  async function readPages(source: ReturnType<typeof open>) {
    const { findStoryPicture, ...searchable } = await source.loadSearchable()

    return {
      searchable,
      pictures: await Promise.all(searchable.stories.map(({ id }) => findStoryPicture(id))),
      components: await source.listComponents(),
      card: await source.loadComponent("card"),
      tabs: await source.loadComponent("tabs"),
      gone: await source.loadComponent("gone"),
      accessibility: await source.loadAccessibility()
    }
  }

  const whole = await readPages(open())
  openRuns.mockClear()
  const rows = await readPages(open(briefs))
  vi.useRealTimers()

  expect(rows).toEqual(whole)
  expect(openRuns).not.toHaveBeenCalled()
  expect(new Set(openRun.mock.calls.flat())).toEqual(new Set(["2026-01-20T00-00-00-000Z"]))
  expect(whole.accessibility).toMatchObject({ stopped: { runTitle: "Tabs", count: 1 } })
  expect(whole.accessibility.openByWeek.map(({ count }) => count)).toEqual([2, 0, 2, 2, 2, 2])
  expect(whole.card).toMatchObject({ isInReview: true, versions: [{ author: { name: "Kat Larsson" } }] })
  expect(whole.searchable.stories.map(({ id }) => id)).toContain("list--new")
})
