import type { BaselineEntry, BaselineManifest, CaptureEnvironment, RecordedFailure } from "../contracts/baselines.ts"

/** Everything approved for one story before this run. */
export interface StoryBaseline {
  /** What is approved in this environment. */
  baseline: BaselineEntry | null
  /** The newest approved image from another environment, when this one has none. */
  previous: { environment: CaptureEnvironment; image: string } | null
  /** Violations accepted in this environment, or else in the newest one that has the story. */
  acceptedViolations: Readonly<Record<string, number>>
  /** How the story already fails on the main branch, from the same environment as the violations. */
  knownFailure: RecordedFailure | null
  /** Whether someone marked the story as flaky, from the same environment as the violations. */
  isFlaky: boolean
}

/**
 * Finds what was approved for a story. `earlier` holds the other environments, newest first. Each story looks through all
 * of them, because a review can be half finished in one environment when the next upgrade arrives.
 */
export function findStoryBaseline(
  key: string,
  manifest: BaselineManifest | null,
  earlier: readonly BaselineManifest[]
): StoryBaseline {
  const baseline = manifest?.entries[key] ?? null
  const earlierEntries = earlier.flatMap(({ environment, entries }) => {
    const entry = entries[key]

    return entry ? [{ environment, ...entry }] : []
  })
  const newest = baseline ?? earlierEntries[0]
  const previous = earlierEntries.flatMap(({ environment, image }) => (image ? [{ environment, image }] : []))

  return {
    baseline,
    previous: baseline?.image ? null : (previous[0] ?? null),
    acceptedViolations: newest?.violations ?? {},
    knownFailure: newest?.failure ?? null,
    isFlaky: newest?.flaky === true
  }
}
