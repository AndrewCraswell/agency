import type { BaselineEntry, BaselineManifest, CaptureEnvironment } from "../contracts/baselines.ts"

/** Everything approved for one story before this run. */
export interface StoryBaseline {
  /** What is approved in this environment. */
  baseline: BaselineEntry | null
  /** The newest approved image from another environment, when this one has none. */
  previous: { environment: CaptureEnvironment; image: string } | null
  /** Violations accepted in this environment, or else in the newest one that has the story. */
  acceptedViolations: Readonly<Record<string, number>>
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
  const previous = earlierEntries.flatMap(({ environment, image }) => (image ? [{ environment, image }] : []))

  return {
    baseline,
    previous: baseline?.image ? null : (previous[0] ?? null),
    acceptedViolations: (baseline ?? earlierEntries[0])?.violations ?? {}
  }
}
