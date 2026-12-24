import { orderBy } from "es-toolkit"
import type { PicturesToReview, ReviewReason, RunSummary, StoryToReview } from "../contracts/reporter.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"

export type ReviewPart = "image" | "violations"

/** The most urgent first. */
const REASONS: readonly [ReviewReason, (result: StoryResult) => boolean][] = [
  ["failed", hasNewFailure],
  ["changed", (result) => hasOpenPicture(result, "changed")],
  ["accessibility", (result) => hasFailedAccessibility(result) || !isSettled(result, "violations")],
  ["new", (result) => hasOpenPicture(result, "new")],
  ["removed", (result) => result.outcome.status === "removed" && !isSettled(result, "image")]
]

/** Whether a person must decide on this part of a result before it can pass. */
export function needsReview(result: StoryResult, part: ReviewPart): boolean {
  const { outcome } = result

  if (outcome.status === "failed") {
    return false
  }

  if (outcome.status === "removed") {
    return part === "image"
  }

  return part === "image" ? outcome.visual.status !== "unchanged" : hasNewViolations(result)
}

/** Whether a story failed in a way that the main branch doesn't. Nobody can accept it, so it blocks the merge. */
export function hasNewFailure(result: StoryResult): boolean {
  return result.outcome.status === "failed" && !hasKnownFailure(result)
}

/** Whether a story fails the way it already does on the main branch, where someone recorded it. */
export function hasKnownFailure({ decisions, outcome }: StoryResult): boolean {
  return outcome.status === "failed" && (outcome.isKnown === true || decisions.failure === "accepted")
}

/** Why a result doesn't pass, the most urgent reason first. Empty when it passes. */
export function listReasons(result: StoryResult): ReviewReason[] {
  return REASONS.filter(([, applies]) => applies(result)).map(([reason]) => reason)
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

export function hasNewViolations({ outcome }: StoryResult): boolean {
  return (
    outcome.status === "captured" &&
    outcome.accessibility.status === "checked" &&
    !outcome.accessibility.strict &&
    outcome.accessibility.violations.some(({ isNew }) => isNew)
  )
}

export function summarizeRun(run: RunRecord): RunSummary {
  const count = (matches: (result: StoryResult) => boolean) => run.results.filter(matches).length
  const countVisual = (status: string) =>
    count(({ outcome }) => outcome.status === "captured" && outcome.visual.status === status)

  return {
    passed: run.results.every(passes),
    total: run.results.length,
    notCaptured: count(({ unchangedSince }) => unchangedSince !== undefined),
    unchanged: countVisual("unchanged"),
    changed: countVisual("changed"),
    new: countVisual("new"),
    removed: count(({ outcome }) => outcome.status === "removed"),
    failed: count(hasNewFailure),
    knownFailures: count(hasKnownFailure),
    unstable: count(isUnstable),
    accessibilityFailures: count((result) => hasNewViolations(result) || hasFailedAccessibility(result)),
    toReview: listStoriesToReview(run.results)
  }
}

function isUnstable({ outcome }: StoryResult): boolean {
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
      reasons: REASONS.filter(([, applies]) => modes.some(applies)).map(([reason]) => reason),
      difference: measureDifference(modes[0]!),
      unstable: modes.some(isUnstable),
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

function findPictures({ outcome }: StoryResult): PicturesToReview | null {
  if (outcome.status === "removed") {
    return null
  }

  if (outcome.status === "failed") {
    return outcome.image === null ? null : { before: null, after: outcome.image, areas: [] }
  }

  const { visual, accessibility } = outcome

  if (visual.status === "changed" && visual.comparison.status === "different") {
    return { before: visual.baseline, after: visual.image, areas: visual.comparison.areas }
  }

  const violations = accessibility.status === "checked" ? accessibility.violations : []
  const elements = violations.filter(({ isNew }) => isNew).flatMap((violation) => violation.elements)

  return { before: null, after: visual.image, areas: elements.flatMap(({ box }) => (box ? [box] : [])) }
}
