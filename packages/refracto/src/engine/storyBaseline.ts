import type { BaselineEntry, BaselineManifest, CaptureEnvironment, RecordedFailure } from "../contracts/baselines.ts"
import type { StoredLook } from "./storedLook.ts"

/** Everything approved for one story before this run. */
export interface StoryBaseline {
  /** What is approved in this environment. */
  baseline: BaselineEntry | null
  /** The newest approved image from another environment, when this one has none. */
  previous: (StoredLook & { environment: CaptureEnvironment }) | null
  /** Violations accepted in this environment, or else in the newest one that has the story. */
  acceptedViolations: Readonly<Record<string, number>>
  /** How the story already fails on the main branch, from the same environment as the violations. */
  knownFailure: RecordedFailure | null
  /**
   * Whether someone marked the story as flaky, from the same environment as the violations. The mark only counts together
   * with an approved image, so that a story which never had one can't pass.
   */
  isFlaky: boolean
}

/** Whether nobody has ever approved a look of the story. It is captured twice then. */
export function hasNoLook({ baseline, previous }: StoryBaseline): boolean {
  return !baseline?.image && !previous
}

/**
 * Finds what was approved for each story. `earlier` holds the other environments, newest first. Each story looks through
 * all of them, because a review can be half finished in one environment when the next upgrade arrives.
 */
export function createBaselineFinder(
  manifest: BaselineManifest | null,
  earlier: readonly BaselineManifest[]
): (key: string) => StoryBaseline {
  return (key) => findStoryBaseline(key, manifest, earlier)
}

function findStoryBaseline(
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

  const previous = earlierEntries.flatMap(({ environment, image, ignored }) =>
    image ? [{ environment, image, ...(ignored && { ignored }) }] : []
  )

  return {
    baseline,
    previous: baseline?.image ? null : (previous[0] ?? null),
    acceptedViolations: newest?.violations ?? {},
    knownFailure: newest?.failure ?? null,
    isFlaky: newest?.flaky === true && Boolean(baseline?.image ?? previous[0])
  }
}
