import { expect, it } from "vite-plus/test"
import { runsIn } from "../adapters/objectStorage.ts"
import { pagesIn } from "../adapters/pageTree.ts"
import type { LinePage, SavedRun } from "../adapters/savedRun.ts"
import { collect } from "../collect.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord, StoryOutcome, StoryResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import {
  canTakeBack,
  saveAnswer,
  saveSettled,
  saveSharedFlakyMark,
  takeAnswerBack,
  type Asked
} from "../engine/answers.ts"
import {
  saveDecisions,
  saveFlakyMark,
  saveReview,
  takeReviewBack,
  type Decided,
  type ReviewDecision
} from "../engine/decisions.ts"
import { hasFailedAccessibility, hasNewFailure, hasNewViolations, needsReview } from "../engine/gate.ts"
import { createChance, type Chance } from "../fixtures/chance.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { memoryRecords } from "../fixtures/memoryRecords.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { findVerdict, isChange } from "../review/local/describeChanges.ts"
import { toStandIns } from "../runPage.ts"
import { joinRun, sliceRun } from "../slicedRun.ts"
import { NO_TALLY } from "../storyTally.ts"

const PARTS = [0, 1, 2, 3]
const ORDERS = 40
const STEPS = 10
const PEOPLE = ["ada", "ben", "cleo"]
const MODES = ["dark", "light"]
const SIZES = { fewResults: 6, mostResults: 10, mostLines: 5 }

/** What can be the matter with a story in one mode. */
function chooseOutcome(chance: Chance, image: string): Pick<StoryResult, "baseline" | "outcome"> {
  const baseline = { image, violations: {} }

  const capture = (
    visual: Extract<StoryOutcome, { status: "captured" }>["visual"],
    issues: "blocking" | "new" | "none" = "none"
  ): StoryOutcome => ({
    status: "captured",
    content: null,
    visual,
    accessibility: {
      status: "checked",
      reused: false,
      strict: issues === "blocking",
      violations:
        issues === "none" ? [] : ["color-contrast", "label"].map((rule) => ({ ...contrast, rule, isNew: true }))
    }
  })

  const changed = {
    status: "changed",
    image: `new-${image}`,
    baseline: image,
    comparison: { status: "unavailable" },
    unstable: false
  } as const

  const failed = { status: "failed", reason: "render", message: "No", image: null, content: null } as const

  return chance.pick<Pick<StoryResult, "baseline" | "outcome">>([
    ...Array.from({ length: 4 }, () => ({
      baseline,
      outcome: capture({ status: "unchanged", image, unstable: false })
    })),
    ...Array.from({ length: 6 }, () => ({ baseline, outcome: capture(changed) })),
    { baseline, outcome: capture(changed, "new") },
    { baseline, outcome: capture({ status: "unchanged", image, unstable: false }, "new") },
    { baseline: null, outcome: capture({ status: "new", image: `new-${image}`, previous: null }) },
    { baseline, outcome: { status: "removed" } },
    { baseline, outcome: { ...failed, isKnown: true } },
    ...(chance.happens(0.1) ? [{ baseline, outcome: failed }] : []),
    ...(chance.happens(0.1) ? [{ baseline, outcome: capture(changed, "blocking") }] : [])
  ])
}

function createResults(chance: Chance): StoryResult[] {
  return Array.from({ length: 14 }, (_, index) => `part-${String.fromCodePoint(97 + index)}`).flatMap((component) =>
    ["one", "two"].flatMap((story) =>
      MODES.map((mode) => {
        const storyId = `${component}--${story}`

        return createResult({
          key: `${storyId}/${mode}`,
          storyId,
          title: component,
          name: story,
          mode,
          durationMs: 5,
          ...chooseOutcome(chance, `${storyId}-${mode}`)
        })
      })
    )
  )
}

interface Reader {
  records: RecordStore
  load(this: void): Promise<RunRecord>
}

/** Reads the whole run for everything, so it can't miss anything. */
function wholeRecords(): RecordStore {
  const records = memoryRecords()

  return {
    ...records,
    async updateRun(id, change) {
      const changed = await joinRun(await change(sliceRun((await records.loadRun(id))!)))
      await records.saveRun(changed)

      return sliceRun(changed)
    }
  }
}

async function openReader(records: RecordStore, run: RunRecord): Promise<Reader> {
  await records.saveRun(run)
  await records.updateBaselines(
    run,
    run.results.flatMap(({ baseline, key }) => (baseline ? [{ key, from: null, to: baseline }] : []))
  )

  return { records, load: async () => (await records.loadRun(run.id))! }
}

type Step = (records: RecordStore, run: RunRecord) => Promise<SlicedRun>

/** Everything that nothing holds up. */
const approveReady: Decided = (key, { results }) => {
  const result = results.find((candidate) => candidate.key === key)

  return result &&
    needsReview(result, "image") &&
    !hasNewFailure(result) &&
    !hasFailedAccessibility(result) &&
    !hasNewViolations(result)
    ? [{ key, part: "image", decision: "accepted" }]
    : []
}

function chooseDecisions(chance: Chance, { results }: RunRecord): Decided {
  if (chance.happens(0.3)) {
    return approveReady
  }

  return Array.from({ length: chance.pick([1, 2, 6]) }, () => chance.pick(results)).flatMap(
    ({ key }): ReviewDecision[] => {
      const reasons = { "color-contrast": chance.pick(["Brand", "Later", `Part ${key}`]), label: "Later" }

      return chance.happens(0.7)
        ? [
            { key, part: "image", decision: "accepted" },
            { key, part: "violations", decision: "accepted", reasons }
          ]
        : [{ key, part: "image", decision: "rejected" }]
    }
  )
}

function chooseShared(chance: Chance, run: RunRecord, { asked, at }: { asked: readonly Asked[]; at: number }): Step {
  const personId = chance.pick(PEOPLE)
  const submittedAt = new Date(Date.UTC(2026, 0, 1, 0, at)).toISOString()
  const review = { reviewer: { name: personId, email: `${personId}@example.com` }, submittedAt, note: "" }

  if (chance.happens(0.3) && canTakeBack(run, personId)) {
    return (records, latest) => takeAnswerBack(records, latest, latest, { personId, asked })
  }

  if (chance.happens(0.15)) {
    const { isFlaky = false, storyId } = chance.pick(run.results)

    return (records, latest) =>
      saveSharedFlakyMark(records, latest, { storyIds: [storyId], isFlaky: !isFlaky }, latest, asked)
  }

  if (chance.happens(0.1)) {
    return (records, latest) => saveSettled(records, latest, latest, asked.slice(1))
  }

  const decisions = chooseDecisions(chance, run)

  return (records, latest) => saveAnswer(records, latest, decisions, review, latest, { personId, asked })
}

function chooseSingle(chance: Chance, run: RunRecord, at: number): Step {
  const name = chance.pick(PEOPLE)
  const reviewer = { name, email: `${name}@example.com` }
  const review = { reviewer, submittedAt: new Date(Date.UTC(2026, 0, 1, 0, at)).toISOString(), note: "" }

  if (chance.happens(0.3)) {
    return (records, latest) => takeReviewBack(records, latest, run.review?.reviewer ?? reviewer, latest)
  }

  if (chance.happens(0.15)) {
    const { isFlaky = false, storyId } = chance.pick(run.results)

    return (records, latest) => saveFlakyMark(records, latest, { storyIds: [storyId], isFlaky: !isFlaky }, latest)
  }

  const decisions = chooseDecisions(chance, run)

  // Only the app decides about everything at once. The terminal names what it is about.
  return chance.happens(0.3) && Array.isArray(decisions)
    ? (records, latest) => saveDecisions(records, latest, decisions, latest)
    : (records, latest) => saveReview(records, latest, decisions, review, latest)
}

async function take(step: Step, { load, records }: Reader) {
  try {
    await step(records, await load())

    return null
  } catch (error) {
    return error instanceof Error ? error.message : "Something else"
  }
}

type Counts = Readonly<Record<"approved" | "held" | "open" | "rejected", number>>

function countVerdicts(slice: RunRecord, sizeOf: (index: number) => number): Counts {
  const counts = { approved: 0, held: 0, open: 0, rejected: 0 }

  slice.results.forEach((result, index) => {
    if (isChange(result)) {
      counts[findVerdict(slice, result) ?? "open"] += sizeOf(index)
    }

    counts.held += result.heldApprovals ? sizeOf(index) : 0
  })

  return counts
}

/** Counts what is decided from the sums that the run's own file has, and from its lines, without reading a result. */
async function readSums(objects: ReturnType<typeof memoryObjects>) {
  const [file] = await objects.list("run-records/", 1)
  const saved: SavedRun = JSON.parse(new TextDecoder().decode((await objects.read(file!.key))!.bytes))
  const pages = pagesIn(objects)

  const byTally = [saved.changes, saved.settled].flatMap((root) => {
    const { kinds, stories } = root?.tally ?? NO_TALLY

    return stories.flatMap(([places, results]) =>
      places.map((place, index) => ({ kind: kinds[place]!, count: results[index]! }))
    )
  })

  const lines = await collect(pages.list(saved.lines))
  const read = await Promise.all(lines.map(({ hash }) => pages.read<LinePage>(hash)))

  const byLine = read.flatMap(({ kinds, lines: stories }) =>
    stories.flatMap(({ shots }) => shots.map(([, kind]) => ({ kind: kinds[kind]!, count: 1 })))
  )

  const count = (found: typeof byTally) =>
    countVerdicts(
      toStandIns(
        saved,
        found.map(({ kind }) => kind)
      ),
      (index) => found[index]!.count
    )

  return [count(byTally), count(byLine)]
}

/** Decides in one random order, on pages and on the whole run. Returns the first difference, or null when there is none. */
async function play(seed: number): Promise<string | null> {
  const chance = createChance(seed)
  const isShared = chance.happens(0.6)

  const asked = PEOPLE.flatMap((personId) =>
    chance.happens(0.6) ? [{ personId, isOptional: chance.happens(0.3) }] : []
  )

  const run = { ...createRun(createResults(chance)), id: "2026-01-01", branch: "cards" }
  const objects = memoryObjects()
  const baselines = memoryRecords()
  const paged = await openReader({ ...baselines, ...runsIn(objects, SIZES) }, run)
  const whole = await openReader(wholeRecords(), run)
  const story: string[] = []

  for (let at = 0; at < STEPS; at += 1) {
    const latest = await whole.load()
    const step = isShared ? chooseShared(chance, latest, { asked, at }) : chooseSingle(chance, latest, at)
    const [refusal, expectedRefusal] = [await take(step, paged), await take(step, whole)]
    const [found, expected] = [await paged.load(), await whole.load()]

    const [entries, expectedEntries] = await Promise.all(
      [paged, whole].map(async ({ records }) => (await records.loadBaselines(run))?.entries)
    )

    const counts = countVerdicts(expected, () => 1)
    const sums = await readSums(objects)
    story.push(`step ${at}: ${expectedRefusal ?? "saved"}`)

    try {
      expect(refusal).toBe(expectedRefusal)
      expect(found).toEqual(expected)
      expect(entries).toEqual(expectedEntries)
      expect(sums).toEqual([counts, counts])
    } catch (error) {
      return [`order ${seed}`, ...story, error instanceof Error ? error.message : ""].join("\n")
    }
  }

  return null
}

it.each(PARTS)(
  "decides on the pages of a run like on the whole of it, whatever the order is (part %i)",
  async (part) => {
    for (let seed = part; seed < ORDERS; seed += PARTS.length) {
      expect(await play(seed)).toBeNull()
    }
  },
  60_000
)
