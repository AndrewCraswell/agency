import { groupBy, once, partition } from "es-toolkit"
import type { Box, FailureReason, ImageComparison, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import type { TestRecord } from "../../contracts/testRecord.ts"
import { findPreviousComparison } from "../../engine/decisions.ts"
import {
  hasFailedAccessibility,
  hasKnownFailure,
  hasNewFailure,
  hasNewViolations,
  isSetAside,
  needsReview
} from "../../engine/gate.ts"
import { headOf, readChanges, readSlices } from "../../slicedRun.ts"
import type { Change, Picture, Shot, StoryFailure, TestResult, TestDetails, TestStep, Verdict } from "../model.ts"
import { canBeFlaky, type DecidableChange, type DecidableShot } from "../verdicts.ts"
import { describeIssues } from "./describeIssues.ts"
import { backgroundOf, describeModeOf } from "./describeMode.ts"
import { describeStory } from "./describeStory.ts"
import { findLooks, findPictures } from "./findPictures.ts"
import { findContent, frameContent } from "./frameContent.ts"
import { isUncompared, lacksPicture } from "./isUncompared.ts"
import type { FindPicture } from "./pictures.ts"

const REVIEW_PARTS = ["image", "violations"] as const

const TEST_FAILURE_TITLE = "The interaction test failed"

const STORY_FAILURES: Record<Exclude<FailureReason, "play">, Omit<StoryFailure, "details">> = {
  missing: { label: "Didn’t load", title: "Storybook couldn’t load this story" },
  render: { label: "Didn’t render", title: "The story didn’t render" },
  timeout: { label: "Took too long", title: "The story took too long" },
  browser: { label: "Browser stopped", title: "The browser stopped" }
}

/** Groups a run's results by story, and keeps the stories that a person has to look at. */
export function listChangedStories(run: Pick<RunRecord, "results">): StoryResult[][] {
  return listStories(run).filter((results) => results.some(isChange))
}

/** Lists the stories that nobody has to look at: the flaky ones, then those that already fail on the main branch. */
export function listStoriesSetAside(run: RunRecord): StoryResult[][] {
  const [, ...setAside] = SHOWN

  return setAside.flatMap((isWanted) => listStories(run).filter(isWanted))
}

type IsWanted = (results: readonly StoryResult[]) => boolean

const isChanged: IsWanted = (results) => results.some(isChange)

/**
 * The stories that a review shows. First the ones to look at. Nobody has to look at the flaky ones, and at those that
 * already fail on the main branch.
 */
const SHOWN: readonly IsWanted[] = [
  isChanged,
  (results) => !isChanged(results) && results.some(isSetAside),
  (results) => !isChanged(results) && !results.some(isSetAside) && results.some(hasKnownFailure)
]

/** Whether a review shows a story. */
export const isShown: IsWanted = (results) => SHOWN.some((isWanted) => isWanted(results))

/** Describes every story that a review shows, one slice of the run after the other. */
export async function* listChanges(run: SlicedRun, findPicture: FindPicture): AsyncGenerator<Change, void> {
  const shown = showRun(run)

  for (const isWanted of SHOWN) {
    for await (const [slice] of readChanges(run)) {
      yield* await Promise.all(
        listStories(slice)
          .filter(isWanted)
          .map((results) => describeChange(shown, results, findPicture))
      )
    }
  }
}

/** Enough to find a story with a check in almost every run. One story isn't worth reading a large run for. */
const FEW_SLICES = 4

/** Describes one story, when a review shows it. */
export async function findChange(run: SlicedRun, storyId: string, findPicture: FindPicture): Promise<Change | null> {
  const results = await findStory(run, storyId)

  return results && isShown(results) ? describeChange(showRun(run, FEW_SLICES), results, findPicture) : null
}

/** Finds the results of one story. Null when the run doesn't have it. */
export async function findStory(run: SlicedRun, storyId: string): Promise<readonly StoryResult[] | null> {
  for await (const [{ results }] of readSlices(run, storyId)) {
    const found = results.filter((result) => result.storyId === storyId)

    if (found.length > 0) {
      return found
    }
  }

  return null
}

/** What the pictures of a run need to know about the rest of it. */
export interface ShownRun {
  /** The run without its results. */
  head: RunRecord
  /** Finds the modes in which at least one story was checked. */
  findCheckedModes(this: void): Promise<ReadonlySet<string>>
}

export const showRun = (run: SlicedRun, mostSlices = Infinity): ShownRun => ({
  head: headOf(run),
  findCheckedModes: once(() => findCheckedModes(run, mostSlices))
})

export function listStories(run: Pick<RunRecord, "results">): StoryResult[][] {
  return Object.values(groupBy(run.results, ({ storyId }) => storyId))
}

/** Whether a person has to look at this screenshot. */
export function isChange(result: StoryResult): boolean {
  return (
    hasNewFailure(result) || hasFailedAccessibility(result) || REVIEW_PARTS.some((part) => needsReview(result, part))
  )
}

/** What there is to decide about a story, without looking for its pictures. */
export function describeDecisions(
  { missingPictures, review }: Pick<RunRecord, "missingPictures" | "review">,
  results: readonly StoryResult[]
): DecidableChange {
  const missing = new Set(missingPictures)
  const shots = results.map((result) => describeDecision({ review }, result, lacksPicture(result, missing)))

  return { ...decideTogether(results, shots), shots, issues: describeIssues(results) }
}

/** What one mode has to do with the others. */
function decideTogether(results: readonly StoryResult[], shots: readonly DecidableShot[]) {
  const newFailures = results.filter((result) => result.outcome.status === "failed" && !hasKnownFailure(result))
  const failures = newFailures.length > 0 ? newFailures : results.filter(hasKnownFailure)

  // Another branch can add a mode without the mark. When that one needs a review, so does the story, until someone marks it.
  const hasUnmarkedChange = results.some(
    (result, index) => isChange(result) && !result.isFlaky && canBeFlaky(shots[index]!)
  )

  return {
    id: results[0]!.storyId,
    needsDecision: results.some((result) => isChange(result) || isSetAside(result)),
    failsOnMain: newFailures.length === 0 && failures.length > 0,
    failure: describeFailure(failures),
    flaky: results.some(({ isFlaky }) => isFlaky) && !hasUnmarkedChange ? { evidence: null } : null
  }
}

function describeDecision(
  run: Pick<RunRecord, "review">,
  result: StoryResult,
  cannotCompare: boolean
): Required<DecidableShot> {
  return {
    id: result.mode,
    isUncompared: cannotCompare,
    // A story that failed right after a browser upgrade has no `before`. Its mark still says that it was approved earlier.
    isNew: findLooks(result).before === null && !result.isFlaky,
    isRemoved: result.outcome.status === "removed",
    toDecide: findSubject(result),
    verdict: findVerdict(run, result),
    hasFailed: result.outcome.status === "failed"
  }
}

/** Describes one story in all its modes, and what there is to decide in each. */
export async function describeChange(
  run: ShownRun,
  results: readonly StoryResult[],
  findPicture: FindPicture
): Promise<Change> {
  const first = results[0]!
  const { component, kind } = describeStory(first)
  const changes = results.filter(isChange)
  const shots = await Promise.all(results.map((result) => describeShot(run, result, findPicture)))
  const together = decideTogether(results, shots)

  return {
    ...together,
    title: component,
    subtitle: first.name,
    kind,
    status: describeStatus(together.failsOnMain && changes.length > 0 ? changes : results),
    shots,
    size: null,
    spread: null,
    issues: describeIssues(results),
    isUnstable: results.some(
      ({ outcome }) =>
        outcome.status === "captured" && outcome.visual.status !== "unchanged" && outcome.visual.unstable === true
    ),
    owner: null
  }
}

/**
 * Finds what was decided about one screenshot. A story with a new failure can't be approved, so a finished review rejects
 * it.
 */
export function findVerdict(run: Pick<RunRecord, "review">, result: StoryResult): Verdict | null {
  if (!isChange(result)) {
    return null
  }

  const decisions = REVIEW_PARTS.flatMap((part) => (needsReview(result, part) ? [result.decisions[part]] : []))
  const isBlocked = hasNewFailure(result) || hasFailedAccessibility(result)

  if (decisions.includes("rejected") || (isBlocked && run.review)) {
    return "rejected"
  }

  return !isBlocked && decisions.every((decision) => decision === "accepted") ? "approved" : null
}

/** Says what there is to look at in one screenshot. A flaky one can be decided on too, although nobody has to. */
function findSubject(result: StoryResult): Shot["toDecide"] {
  if (hasNewFailure(result) || isSetAside(result) || needsReview(result, "image")) {
    return "picture"
  }

  return hasFailedAccessibility(result) || hasNewViolations(result) ? "issues" : null
}

async function describeShot(run: ShownRun, result: StoryResult, findPicture: FindPicture): Promise<Shot> {
  const { head } = run
  const background = backgroundOf(head, result.mode)

  const comparison = findComparison(result)
  const areas = findChangedAreas(result)

  const [{ whole, compared, ignored, hasBefore }, cannotCompare] = await Promise.all([
    findPictures(result, (hash) => findPicture(hash, background)),
    isUncompared(result, findPicture)
  ])

  const pages = [whole.before, whole.after, compared.before, compared.after].flatMap((picture) =>
    picture ? [picture.page ?? picture] : []
  )

  const content = frameContent(findContent(result), [...areas, ...ignored], {
    width: Math.max(0, ...pages.map(({ width }) => width)),
    height: Math.max(0, ...pages.map(({ height }) => height))
  })

  const show = (picture: Picture | null) => picture && { ...picture, content }

  return {
    ...describeDecision(head, result, cannotCompare),
    storyId: result.storyId,
    file: result.file,
    ...describeModeOf(head, result),
    example: null,
    before: show(whole.before ?? compared.before),
    after: show(whole.after),
    ...(ignored.length > 0 && { compared: { before: show(compared.before), after: show(compared.after) } }),
    isBeforeMissing: hasBefore && compared.before === null,
    isChanged: comparison?.status !== "same",
    isFromEarlierRun: result.unchangedSince !== undefined,
    percent: describePercent(comparison),
    areas,
    styles: null,
    parts: [],
    test: describeTest(result),
    passedRules: findPassedRules(result),
    checkOffBy: await findCheckOff(run, result)
  }
}

function findPassedRules({ outcome }: StoryResult): Shot["passedRules"] {
  return outcome.status === "captured" && outcome.accessibility.status === "checked"
    ? (outcome.accessibility.passes ?? null)
    : null
}

/**
 * A run doesn't say why a check was off. It was the story when another one in the same mode was checked. Otherwise it can be
 * the project, the mode, or every story by itself.
 */
async function findCheckOff(run: ShownRun, result: StoryResult): Promise<Shot["checkOffBy"]> {
  if (!isCheckOff(result)) {
    return null
  }

  return (await run.findCheckedModes()).has(result.mode) ? "story" : "unknown"
}

async function findCheckedModes(run: SlicedRun, mostSlices: number): Promise<ReadonlySet<string>> {
  const all = Object.keys(headOf(run).modes)
  const found = new Set<string>()
  let count = 0

  async function* readFrom() {
    // These show what the settled stories are like, so they usually have all modes already.
    yield* run.saved.readExamples()
    yield* run.saved.readChanges()
  }

  for await (const { results } of readFrom()) {
    results
      .filter((result) => result.outcome.status === "captured" && !isCheckOff(result))
      .forEach(({ mode }) => found.add(mode))

    count += 1

    if (count >= mostSlices || all.every((mode) => found.has(mode))) {
      break
    }
  }

  return found
}

function isCheckOff({ outcome }: StoryResult): boolean {
  return outcome.status === "captured" && outcome.accessibility.status === "off"
}

/** Returns null when there is nothing to compare with. */
export function findComparison(result: StoryResult): ImageComparison | null {
  const { outcome } = result

  if (outcome.status !== "captured") {
    return null
  }

  if (outcome.visual.status === "unchanged") {
    return { status: "same" }
  }

  return outcome.visual.status === "changed" ? outcome.visual.comparison : findPreviousComparison(result)
}

/** Finds the parts of a story's picture that differ from the one before. */
export function findChangedAreas(result: StoryResult): readonly Box[] {
  const comparison = findComparison(result)

  return comparison?.status === "different" ? comparison.areas : []
}

function describePercent(comparison: ImageComparison | null): number | null {
  if (!comparison || comparison.status === "unavailable") {
    return null
  }

  return comparison.status === "same" ? 0 : (comparison.differentPixels / comparison.totalPixels) * 100
}

function describeStatus(results: readonly StoryResult[]): Change["status"] {
  if (results.every(({ outcome }) => outcome.status === "removed")) {
    return "removed"
  }

  const isNew = results.every(
    ({ outcome }) => outcome.status === "captured" && outcome.visual.status === "new" && !outcome.visual.previous
  )

  return isNew ? "new" : "changed"
}

/** Describes the first mode in which the story itself failed. */
function describeFailure(failures: readonly StoryResult[]): StoryFailure | null {
  for (const { outcome } of failures) {
    if (outcome.status === "failed" && outcome.reason !== "play") {
      return { ...STORY_FAILURES[outcome.reason], details: outcome.message }
    }
  }

  return null
}

/** Describes the story's test in one mode. Returns null when it has none, or when the story failed before it. */
function describeTest({ file, hasTest, outcome }: StoryResult): TestResult | null {
  if (outcome.status === "captured") {
    return hasTest ? { hasFailed: false, message: null, details: describeRecord(outcome.test, null) } : null
  }

  if (outcome.status === "removed") {
    return null
  }

  const details = describeRecord(outcome.test, file)

  if (outcome.reason === "play") {
    return { hasFailed: true, message: { title: TEST_FAILURE_TITLE, details: outcome.message }, details }
  }

  // The story's own failure already says that it ran out of time. The steps say where.
  return details && { hasFailed: true, message: null, details }
}

function describeRecord(test: TestRecord | undefined, file: string | null): TestDetails | null {
  if (!test) {
    return null
  }

  const { durationMs, failure, leftOut = 0, renderMs } = test

  return {
    durationMs: durationMs + (renderMs ?? 0),
    renderMs,
    steps: describeSteps(test),
    leftOutCount: leftOut,
    failure: failure ? { ...failure, file } : null
  }
}

/** An error can also come from the code between the steps. It gets a step of its own, before those that never ran. */
function describeSteps({ failure, steps }: TestRecord): TestStep[] {
  const described = steps.map(({ name, depth = 0, status, durationMs }) => ({ label: name, status, durationMs, depth }))

  if (!failure || described.some(({ status }) => status === "failed")) {
    return described
  }

  const [skipped, ran] = partition(described, ({ status }) => status === "skipped")

  return [...ran, { label: "Error outside a step", status: "failed", durationMs: null, depth: 0 }, ...skipped]
}
