import type { ImageComparison, RunRecord } from "../contracts/runRecord.ts"
import { plural } from "../plural.ts"
import type { Gatherer } from "../slicedRun.ts"

/** Explains why stories that were approved before need review again after the browser or system changed. */
export function describeEnvironmentChange(run: RunRecord): string | null {
  const { add, finish } = gatherEnvironmentChange(run)
  add(run)

  return finish()
}

/** How stories that were approved in an earlier environment compare with how they look in this one. */
export interface EnvironmentChange extends Readonly<Record<ImageComparison["status"], number>> {
  /** The versions of the earlier browsers. */
  versions: readonly string[]
}

interface EnvironmentCounter {
  /** It doesn't need the rest of the run. */
  add(this: void, slice: Pick<RunRecord, "results">): void
  finish(this: void): EnvironmentChange
}

/** The same for a run that comes in slices. */
export function gatherEnvironmentChange(run: Pick<RunRecord, "environment">): Gatherer<string | null> {
  const { add, finish } = countEnvironmentChange()

  return { add, finish: () => explainChange(run, finish()) }
}

export function countEnvironmentChange(): EnvironmentCounter {
  const counts = { same: 0, different: 0, unavailable: 0 } satisfies Record<ImageComparison["status"], number>
  const versions = new Set<string>()

  return {
    add({ results }: Pick<RunRecord, "results">) {
      for (const { outcome } of results) {
        if (outcome.status === "captured" && outcome.visual.status === "new" && outcome.visual.previous) {
          counts[outcome.visual.previous.comparison.status] += 1
          versions.add(outcome.visual.previous.environment.browserVersion)
        }
      }
    },
    finish: (): EnvironmentChange => ({ ...counts, versions: [...versions] })
  }
}

function explainChange(
  { environment }: Pick<RunRecord, "environment">,
  { different, same, unavailable, versions }: EnvironmentChange
): string | null {
  if (versions.length === 0) {
    return null
  }

  const others = versions.filter((version) => version !== environment.browserVersion)

  const sentences = [
    others.length === 0
      ? "The approved images come from an environment that draws pages differently, for example with other fonts."
      : `Chromium changed from ${others.join(" and ")} to ${environment.browserVersion}.`,
    `${plural(same, "story looks", "stories look")} the same as before.`,
    `${plural(different, "story looks", "stories look")} different.`
  ]

  if (unavailable > 0) {
    sentences.push(describeUnavailable(unavailable))
  }

  return sentences.join(" ")
}

export function describeUnavailable(count: number): string {
  return `${plural(count, "story", "stories")} couldn't be compared, because the approved ${
    count === 1 ? "image isn't" : "images aren't"
  } on this machine.`
}
