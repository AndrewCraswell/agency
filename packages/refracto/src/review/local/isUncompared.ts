import type { StoryResult } from "../../contracts/runRecord.ts"
import { needsReview } from "../../engine/gate.ts"
import type { FindPicture } from "./pictures.ts"

/**
 * Whether nobody can see what changed in a story, because its approved picture isn't on this computer. Accepting the story
 * by name in the terminal settles it. In a flaky story, nobody has to see it.
 */
export async function isUncompared(result: StoryResult, findPicture: FindPicture): Promise<boolean> {
  const { decisions, outcome } = result

  return (
    needsReview(result, "image") &&
    outcome.status === "captured" &&
    outcome.visual.status === "changed" &&
    decisions.image !== "accepted" &&
    (await findPicture(outcome.visual.baseline, "")) === null
  )
}
