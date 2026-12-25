import type { ImageComparison, RunRecord } from "../contracts/runRecord.ts"
import { plural } from "../plural.ts"

/** Explains why stories that were approved before need review again after the browser or system changed. */
export function describeEnvironmentChange({ environment, results }: RunRecord): string | null {
  const compared = results.flatMap(({ outcome }) =>
    outcome.status === "captured" && outcome.visual.status === "new" && outcome.visual.previous
      ? [outcome.visual.previous]
      : []
  )

  if (compared.length === 0) {
    return null
  }

  const count = (status: ImageComparison["status"]) =>
    compared.filter(({ comparison }) => comparison.status === status).length

  const versions = new Set(compared.map((previous) => previous.environment.browserVersion))
  versions.delete(environment.browserVersion)

  const sentences = [
    versions.size === 0
      ? "The approved images come from an environment that draws pages differently, for example with other fonts."
      : `Chromium changed from ${[...versions].join(" and ")} to ${environment.browserVersion}.`,
    `${plural(count("same"), "story looks", "stories look")} the same as before.`,
    `${plural(count("different"), "story looks", "stories look")} different.`
  ]

  if (count("unavailable") > 0) {
    sentences.push(describeUnavailable(count("unavailable")))
  }

  return sentences.join(" ")
}

export function describeUnavailable(count: number): string {
  return `${plural(count, "story", "stories")} couldn't be compared, because the approved ${
    count === 1 ? "image isn't" : "images aren't"
  } on this machine.`
}
