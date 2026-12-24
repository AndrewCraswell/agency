import type { BaselineEntry, BaselineManifest, CaptureEnvironment, RecordedFailure } from "../contracts/baselines.ts"
import { parseKey } from "./capturePlan.ts"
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
   * Whether someone marked the story as flaky, from the same environment as the violations. The mark is about the whole
   * story, so a mode that was added since has it too.
   */
  isFlaky: boolean
}

/**
 * Finds what was approved for each story. `earlier` holds the other environments, newest first. Each story looks through
 * all of them, because a review can be half finished in one environment when the next upgrade arrives.
 */
export function createBaselineFinder(
  manifest: BaselineManifest | null,
  earlier: readonly BaselineManifest[]
): (key: string) => StoryBaseline {
  const marks = [...(manifest ? [manifest] : []), ...earlier].map(readMarks)
  const isMarked = (storyId: string) => marks.find((stories) => stories.has(storyId))?.get(storyId) === true

  return (key) => findStoryBaseline(key, manifest, earlier, isMarked)
}

/** Which stories an environment has, and whether any of their modes is marked as flaky. */
function readMarks({ entries }: BaselineManifest): ReadonlyMap<string, boolean> {
  const marks = new Map<string, boolean>()

  for (const [key, { flaky = false }] of Object.entries(entries)) {
    const { storyId } = parseKey(key)
    marks.set(storyId, flaky || marks.get(storyId) === true)
  }

  return marks
}

function findStoryBaseline(
  key: string,
  manifest: BaselineManifest | null,
  earlier: readonly BaselineManifest[],
  isMarked: (storyId: string) => boolean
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
    isFlaky: newest ? newest.flaky === true : isMarked(parseKey(key).storyId)
  }
}
