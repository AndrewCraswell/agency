import { isString } from "es-toolkit"
import type { StoryResult } from "./contracts/runRecord.ts"

/** Lists the hashes of every picture that a review of this result shows. */
export function listPictures({ baseline, outcome }: StoryResult): string[] {
  const visual = outcome.status === "captured" ? outcome.visual : null

  const previous = visual?.status === "new" ? visual.previous : null

  return [
    baseline?.image,
    baseline?.ignored?.image,
    outcome.status === "failed" ? outcome.image : visual?.image,
    outcome.status === "captured" ? outcome.ignored?.image : null,
    visual?.status === "changed" ? visual.baseline : null,
    previous?.image,
    previous?.ignored?.image
  ].filter((hash) => isString(hash))
}
