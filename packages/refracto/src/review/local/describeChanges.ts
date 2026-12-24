import { groupBy, partition } from "es-toolkit"
import type { Box, FailureReason, ImageComparison, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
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
import type { Change, Picture, Shot, StoryFailure, TestResult, TestDetails, TestStep, Verdict } from "../model.ts"
import { canBeFlaky } from "../verdicts.ts"
import { describeIssues } from "./describeIssues.ts"
import { backgroundOf, labelMode } from "./describeMode.ts"
import { describeStory } from "./describeStory.ts"
import { findContent, frameContent } from "./frameContent.ts"
import { isUncompared } from "./isUncompared.ts"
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
export function listChangedStories(run: RunRecord): StoryResult[][] {
  return listStories(run).filter((results) => results.some(isChange))
}

/** Lists the stories that nobody has to look at: the flaky ones, then those that already fail on the main branch. */
export function listStoriesSetAside(run: RunRecord): StoryResult[][] {
  const [flaky, rest] = partition(
    listStories(run).filter((results) => !results.some(isChange)),
    (results) => results.some(isSetAside)
  )

  return [...flaky, ...rest.filter((results) => results.some(hasKnownFailure))]
}

function listStories(run: RunRecord): StoryResult[][] {
  return Object.values(groupBy(run.results, ({ storyId }) => storyId))
}

/** Whether a person has to look at this screenshot. */
export function isChange(result: StoryResult): boolean {
  return (
    hasNewFailure(result) || hasFailedAccessibility(result) || REVIEW_PARTS.some((part) => needsReview(result, part))
  )
}

/** Describes one story in all its modes, and what there is to decide in each. */
export async function describeChange(
  run: RunRecord,
  results: readonly StoryResult[],
  findPicture: FindPicture
): Promise<Change> {
  const first = results[0]!
  const { component, kind } = describeStory(first)
  const changes = results.filter(isChange)
  const newFailures = results.filter((result) => result.outcome.status === "failed" && !hasKnownFailure(result))
  const knownFailures = results.filter(hasKnownFailure)
  const failsOnMain = newFailures.length === 0 && knownFailures.length > 0
  const failures = failsOnMain ? knownFailures : newFailures
  const shots = await Promise.all(results.map((result) => describeShot(run, result, findPicture)))
  // Another branch can add a mode without the mark. When that one needs a review, so does the story, until someone marks it.
  const hasUnmarkedChange = results.some(
    (result, index) => isChange(result) && !result.isFlaky && canBeFlaky(shots[index]!)
  )

  return {
    id: first.storyId,
    title: component,
    subtitle: first.name,
    kind,
    status: describeStatus(failsOnMain && changes.length > 0 ? changes : results),
    shots,
    size: null,
    spread: null,
    issues: describeIssues(results),
    needsDecision: changes.length > 0 || results.some(isSetAside),
    failsOnMain,
    failure: describeFailure(failures),
    flaky: results.some(({ isFlaky }) => isFlaky) && !hasUnmarkedChange ? { evidence: null } : null,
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
export function findVerdict(run: RunRecord, result: StoryResult): Verdict | null {
  if (!isChange(result)) {
    return null
  }

  const decisions = REVIEW_PARTS.filter((part) => needsReview(result, part)).map((part) => result.decisions[part])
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

async function describeShot(run: RunRecord, result: StoryResult, findPicture: FindPicture): Promise<Shot> {
  const background = backgroundOf(run, result.mode)
  const find = async (hash: string | null | undefined): Promise<Picture | null> =>
    hash ? findPicture(hash, background) : null
  const images = findImages(result)
  const comparison = findComparison(result)
  const areas = findChangedAreas(result)
  const [before, after, cannotCompare] = await Promise.all([
    find(images.before),
    find(images.after),
    isUncompared(result, findPicture)
  ])
  const content = frameContent(findContent(result), areas, {
    width: Math.max(before?.width ?? 0, after?.width ?? 0),
    height: Math.max(before?.height ?? 0, after?.height ?? 0)
  })

  return {
    id: result.mode,
    storyId: result.storyId,
    file: result.file,
    modeId: result.mode,
    label: labelMode(run, result.mode),
    example: null,
    before: before && { ...before, content },
    after: after && { ...after, content },
    isBeforeMissing: images.before !== null && before === null,
    isUncompared: cannotCompare,
    // A story that failed right after a browser upgrade has no `before`. Its mark still says that it was approved earlier.
    isNew: images.before === null && !result.isFlaky,
    isRemoved: result.outcome.status === "removed",
    isChanged: comparison?.status !== "same",
    toDecide: findSubject(result),
    verdict: findVerdict(run, result),
    isFromEarlierRun: result.unchangedSince !== undefined,
    hasFailed: result.outcome.status === "failed",
    percent: describePercent(comparison),
    areas,
    styles: null,
    parts: [],
    test: describeTest(result),
    passedRules: findPassedRules(result),
    checkOffBy: findCheckOff(run, result)
  }
}

function findPassedRules({ outcome }: StoryResult): Shot["passedRules"] {
  return outcome.status === "captured" && outcome.accessibility.status === "checked"
    ? (outcome.accessibility.passes ?? null)
    : null
}

/** A run doesn't say why a check was off. When every story in the mode went without one, the story isn't the reason. */
function findCheckOff(run: RunRecord, result: StoryResult): Shot["checkOffBy"] {
  if (!isCheckOff(result)) {
    return null
  }

  const isOnForOthers = run.results.some(
    (other) => other.mode === result.mode && other.outcome.status === "captured" && !isCheckOff(other)
  )

  return isOnForOthers ? "story" : "project"
}

function isCheckOff({ outcome }: StoryResult): boolean {
  return outcome.status === "captured" && outcome.accessibility.status === "off"
}

/** Finds the hashes of the pictures to compare. Without an approved picture there is no `before`. */
export function findImages({ baseline, outcome }: StoryResult): { before: string | null; after: string | null } {
  if (outcome.status !== "captured") {
    return { before: baseline?.image ?? null, after: outcome.status === "failed" ? outcome.image : null }
  }

  const { visual } = outcome

  if (visual.status === "new") {
    return { before: visual.previous?.image ?? null, after: visual.image }
  }

  return { before: visual.status === "changed" ? visual.baseline : visual.image, after: visual.image }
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
