import { orderBy } from "es-toolkit"
import type { PicturesToReview, ReviewReason, RunSummary, StoryToReview } from "../contracts/reporter.ts"
import type { RunRecord, StoryResult, Violation, VisualResult } from "../contracts/runRecord.ts"

export type ReviewPart = "image" | "violations"

/** The most urgent first. */
const REASONS: readonly [ReviewReason, (result: StoryResult) => boolean][] = [
  ["failed", hasNewFailure],
  ["changed", (result) => hasOpenPicture(result, "changed")],
  ["accessibility", (result) => hasFailedAccessibility(result) || !isSettled(result, "violations")],
  ["new", (result) => hasOpenPicture(result, "new")],
  ["removed", (result) => result.outcome.status === "removed" && !isSettled(result, "image")]
]

/**
 * Whether a person must decide on this part of a result before it can pass. The picture of a flaky story can change at any
 * time, so nobody has to. Once someone did, that counts, and its new violations always do.
 */
export function needsReview(result: StoryResult, part: ReviewPart): boolean {
  return canReview(result, part) && !(part === "image" && isPictureExcused(result))
}

/** Whether there is something to decide in this part of a result, also when nobody has to. */
export function canReview(result: StoryResult, part: ReviewPart): boolean {
  const { outcome } = result

  if (outcome.status === "failed") {
    return false
  }

  if (outcome.status === "removed") {
    return part === "image"
  }

  return part === "image" ? outcome.visual.status !== "unchanged" : hasNewViolations(result)
}

/** Whether a story is flaky, and nobody decided on its picture. */
function isPictureExcused({ isFlaky = false, decisions, outcome }: StoryResult): boolean {
  return isFlaky && outcome.status === "captured" && decisions.image === null
}

/** Whether a story failed in a way that the main branch doesn't. Nobody can accept it, so it blocks the merge. */
export function hasNewFailure(result: StoryResult): boolean {
  return result.outcome.status === "failed" && !hasKnownFailure(result) && !result.isFlaky
}

/** Whether a story changed or failed, and doesn't block the merge because someone marked it as flaky. */
export function isSetAside(result: StoryResult): boolean {
  const { isFlaky = false, outcome } = result

  if (outcome.status === "captured") {
    return isPictureExcused(result) && outcome.visual.status !== "unchanged"
  }

  return isFlaky && outcome.status === "failed" && !hasKnownFailure(result)
}

/** Whether a story fails the way it already does on the main branch, where someone recorded it. */
export function hasKnownFailure({ decisions, outcome }: StoryResult): boolean {
  return outcome.status === "failed" && (outcome.isKnown === true || decisions.failure === "accepted")
}

/** Why a result doesn't pass, the most urgent reason first. Empty when it passes. */
export function listReasons(result: StoryResult): ReviewReason[] {
  return REASONS.flatMap(([reason, applies]) => (applies(result) ? [reason] : []))
}

export function passes(result: StoryResult): boolean {
  return (
    !hasNewFailure(result) &&
    !hasFailedAccessibility(result) &&
    isSettled(result, "image") &&
    isSettled(result, "violations")
  )
}

function isSettled(result: StoryResult, part: ReviewPart): boolean {
  return !needsReview(result, part) || result.decisions[part] === "accepted"
}

function hasOpenPicture(result: StoryResult, status: "changed" | "new"): boolean {
  const { outcome } = result

  return outcome.status === "captured" && outcome.visual.status === status && !isSettled(result, "image")
}

/** Accessibility problems that no one can accept: axe itself failed, or the story allows no violations. */
export function hasFailedAccessibility({ outcome }: StoryResult): boolean {
  if (outcome.status !== "captured") {
    return false
  }

  const { accessibility } = outcome

  return (
    accessibility.status === "failed" ||
    (accessibility.status === "checked" && accessibility.strict && accessibility.violations.length > 0)
  )
}

export function hasNewViolations(result: StoryResult): boolean {
  return listNewViolations(result).length > 0
}

/** Lists the new violations that someone can ignore. A story that allows none has no such violations. */
export function listNewViolations({ outcome }: StoryResult): Violation[] {
  return outcome.status === "captured" && outcome.accessibility.status === "checked" && !outcome.accessibility.strict
    ? outcome.accessibility.violations.filter(({ isNew }) => isNew)
    : []
}

/** Whether everything in a run passes. An approval that waits for someone else doesn't count yet. */
export const allPass = ({ results }: Pick<RunRecord, "results">): boolean =>
  results.every((result) => passes(result) && !result.heldApprovals)

export function summarizeRun(run: RunRecord): RunSummary {
  const count = (matches: (result: StoryResult) => boolean) => run.results.filter(matches).length
  const countVisual = (status: VisualResult["status"]) => count((result) => hasPicture(result, status))

  return {
    passed: allPass(run),
    total: run.results.length,
    notCaptured: count(({ unchangedSince }) => unchangedSince !== undefined),
    unchanged: countVisual("unchanged"),
    changed: countVisual("changed"),
    new: countVisual("new"),
    removed: count(({ outcome }) => outcome.status === "removed"),
    failed: count(hasNewFailure),
    knownFailures: count(hasKnownFailure),
    flaky: count(isSetAside),
    unstable: count(isUnstable),
    accessibilityFailures: count((result) => hasNewViolations(result) || hasFailedAccessibility(result)),
    toReview: listStoriesToReview(run.results)
  }
}

/** Whether a story was captured and its picture is unchanged, changed, or new. One that is set aside counts apart. */
export function hasPicture(result: StoryResult, status: VisualResult["status"]): boolean {
  const { outcome } = result

  return outcome.status === "captured" && outcome.visual.status === status && !isSetAside(result)
}

/** Whether two captures of the story disagreed, in this run or in an earlier one. */
export function isUnstable({ outcome }: StoryResult): boolean {
  return outcome.status === "captured" && outcome.visual.unstable === true
}

function listStoriesToReview(results: readonly StoryResult[]): StoryToReview[] {
  const byStory = Map.groupBy(
    results.filter((result) => !passes(result)),
    ({ storyId }) => storyId
  )

  const stories = [...byStory.values()].map((open): StoryToReview => {
    const modes = orderBy(open, [(result) => measureDifference(result) ?? 0], ["desc"])
    const { storyId, title, name } = modes[0]!

    return {
      storyId,
      title,
      name,
      reasons: REASONS.flatMap(([reason, applies]) => (modes.some(applies) ? [reason] : [])),
      difference: measureDifference(modes[0]!),
      unstable: modes.some((result) => result.isFlaky || isUnstable(result)),
      pictures: modes.map(findPictures).find((pictures) => pictures !== null) ?? null
    }
  })

  const urgency = REASONS.map(([reason]) => reason)

  return orderBy(
    stories,
    [({ reasons }) => urgency.indexOf(reasons[0]!), ({ difference }) => difference ?? 0],
    ["asc", "desc"]
  )
}

function measureDifference(result: StoryResult): number | null {
  const { outcome } = result

  return hasOpenPicture(result, "changed") &&
    outcome.status === "captured" &&
    outcome.visual.status === "changed" &&
    outcome.visual.comparison.status === "different"
    ? outcome.visual.comparison.differentPixels / outcome.visual.comparison.totalPixels
    : null
}

function findPictures(result: StoryResult): PicturesToReview | null {
  const { outcome } = result

  if (outcome.status === "removed") {
    return null
  }

  if (outcome.status === "failed") {
    return outcome.image === null ? null : { before: null, after: outcome.image, areas: [] }
  }

  const { visual, accessibility } = outcome

  if (needsReview(result, "image") && visual.status === "changed" && visual.comparison.status === "different") {
    return { before: visual.baseline, after: visual.image, areas: visual.comparison.areas }
  }

  const violations = accessibility.status === "checked" ? accessibility.violations : []
  const elements = violations.filter(({ isNew }) => isNew).flatMap((violation) => violation.elements)

  return { before: null, after: visual.image, areas: elements.flatMap(({ box }) => (box ? [box] : [])) }
}
