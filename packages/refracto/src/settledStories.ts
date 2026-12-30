import type { StoryResult } from "./contracts/runRecord.ts"
import { countSettled } from "./review/local/findOpenViolations.ts"
import { gatherSamples } from "./review/local/gatherSamples.ts"

/**
 * Whether nobody can decide anything about a story, in any of its modes, because nothing in it has changed. No decision ever
 * changes the answer. Two captures that disagreed count as a change, because later runs look for them.
 */
export const isSettled = (story: readonly StoryResult[]): boolean => story.every(isUnchanged)

function isUnchanged({ baseline, outcome }: StoryResult): boolean {
  if (outcome.status !== "captured" || baseline?.failure) {
    return false
  }

  const { accessibility, visual } = outcome

  if (visual.status !== "unchanged" || visual.unstable) {
    return false
  }

  switch (accessibility.status) {
    case "off":
      return true
    case "failed":
      return false
    case "checked":
      return accessibility.violations.every(({ isNew }) => !isNew && !accessibility.strict)
  }
}

export interface SettledSummary {
  /** Whatever asks all settled stories for the best pictures, or for one that was checked, gets the same answer from these. */
  examples: readonly StoryResult[]
  issueCount: number
}

/** Remembers what to know about the settled stories that pass by. */
export function gatherSettled() {
  const samples = gatherSamples()
  /** A result that was checked for accessibility, for each mode. */
  const checked = new Map<string, StoryResult>()
  let issueCount = 0

  return {
    add(this: void, story: readonly StoryResult[]) {
      samples.add({ results: story })
      issueCount += countSettled(story)

      for (const result of story) {
        if (
          !checked.has(result.mode) &&
          result.outcome.status === "captured" &&
          result.outcome.accessibility.status === "checked"
        ) {
          checked.set(result.mode, result)
        }
      }
    },
    finish: (): SettledSummary => ({
      examples: [...new Set([...samples.finish(), ...checked.values()])],
      issueCount
    })
  }
}
