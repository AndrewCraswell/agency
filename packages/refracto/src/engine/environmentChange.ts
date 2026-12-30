import type { ImageComparison, RunRecord } from "../contracts/runRecord.ts"
import { plural } from "../plural.ts"
import type { Gatherer } from "../slicedRun.ts"

/** Explains why stories that were approved before need review again after the browser or system changed. */
export function describeEnvironmentChange(run: RunRecord): string | null {
  const { add, finish } = gatherEnvironmentChange(run)
  add(run)

  return finish()
}

/** The same for a run that comes in slices. */
export function gatherEnvironmentChange({ environment }: Pick<RunRecord, "environment">): Gatherer<string | null> {
  const counts = { same: 0, different: 0, unavailable: 0 } satisfies Record<ImageComparison["status"], number>
  const versions = new Set<string>()

  return {
    add({ results }) {
      for (const { outcome } of results) {
        if (outcome.status === "captured" && outcome.visual.status === "new" && outcome.visual.previous) {
          counts[outcome.visual.previous.comparison.status] += 1
          versions.add(outcome.visual.previous.environment.browserVersion)
        }
      }
    },
    finish() {
      if (versions.size === 0) {
        return null
      }

      versions.delete(environment.browserVersion)

      const sentences = [
        versions.size === 0
          ? "The approved images come from an environment that draws pages differently, for example with other fonts."
          : `Chromium changed from ${[...versions].join(" and ")} to ${environment.browserVersion}.`,
        `${plural(counts.same, "story looks", "stories look")} the same as before.`,
        `${plural(counts.different, "story looks", "stories look")} different.`
      ]

      if (counts.unavailable > 0) {
        sentences.push(describeUnavailable(counts.unavailable))
      }

      return sentences.join(" ")
    }
  }
}

export function describeUnavailable(count: number): string {
  return `${plural(count, "story", "stories")} couldn't be compared, because the approved ${
    count === 1 ? "image isn't" : "images aren't"
  } on this machine.`
}
