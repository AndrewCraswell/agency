import { runsIn } from "../adapters/objectStorage.ts"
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
  type FindDecisions,
  type ReviewDecision
} from "../engine/decisions.ts"
import { hasFailedAccessibility, hasNewFailure, hasNewViolations, needsReview } from "../engine/gate.ts"
import { createChance, type Chance } from "../fixtures/chance.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { memoryRecords } from "../fixtures/memoryRecords.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { joinRun, sliceRun } from "../slicedRun.ts"

export const PEOPLE = ["ada", "ben", "cleo"]
const MODES = ["dark", "light"]
export const SIZES = { fewResults: 6, mostResults: 10, mostLines: 5 }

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

export function createResults(chance: Chance): StoryResult[] {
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

export interface Reader {
  records: RecordStore
  load(this: void): Promise<RunRecord>
}

/** Reads the whole run for everything, so it can't miss anything. */
export function wholeRecords(): RecordStore {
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

export async function openReader(records: RecordStore, run: RunRecord): Promise<Reader> {
  await records.saveRun(run)
  await records.updateBaselines(
    run,
    run.results.flatMap(({ baseline, key }) => (baseline ? [{ key, from: null, to: baseline }] : []))
  )

  return { records, load: async () => (await records.loadRun(run.id))! }
}

export type Step = (records: RecordStore, run: RunRecord) => Promise<SlicedRun>

/** Everything that nothing holds up. */
const approveReady: FindDecisions = (key, { results }) => {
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
    return { find: approveReady, storyIds: new Set() }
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

export function chooseShared(
  chance: Chance,
  run: RunRecord,
  { asked, at }: { asked: readonly Asked[]; at: number }
): Step {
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

export function chooseSingle(chance: Chance, run: RunRecord, at: number): Step {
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

export async function take(step: Step, { load, records }: Reader) {
  try {
    await step(records, await load())

    return null
  } catch (error) {
    return error instanceof Error ? error.message : "Something else"
  }
}

/** Starts a run at random, once on pages and once as a whole. */
export async function startOrder(seed: number) {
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

  return {
    chance,
    objects,
    run,
    paged,
    whole,
    /** The accounts that have to answer, or null when only one person decides. */
    asked: isShared ? asked : null
  }
}
