import type { RunRecord, StoryOutcome } from "../contracts/runRecord.ts"
import type { Gatherer } from "../slicedRun.ts"

/**
 * Whether nothing was approved before this run, here or in an earlier environment. It can't make anything worse, so what
 * fails in it is only where the project starts from.
 */
export function isFirstRun({ onlyStories, results }: Pick<RunRecord, "onlyStories" | "results">): boolean {
  return (
    !onlyStories &&
    results.length > 0 &&
    results.every(({ baseline, outcome }) => baseline === null && !hasEarlierBaseline(outcome))
  )
}

/** The same for a run that comes in slices. */
export function gatherFirstRun(): Gatherer<boolean> {
  let isFirst = false
  let isLater = false

  return {
    add(slice) {
      if (slice.results.length > 0) {
        isFirst ||= isFirstRun(slice)
        isLater ||= !isFirstRun(slice)
      }
    },
    finish: () => isFirst && !isLater
  }
}

function hasEarlierBaseline(outcome: StoryOutcome): boolean {
  switch (outcome.status) {
    case "captured":
      return outcome.visual.status === "new" && Boolean(outcome.visual.previous)
    case "failed":
      return outcome.hasEarlierBaseline === true
    case "removed":
      return false
  }
}
