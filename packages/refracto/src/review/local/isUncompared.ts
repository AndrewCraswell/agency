import type { StoryResult } from "../../contracts/runRecord.ts"
import { canReview } from "../../engine/gate.ts"
import type { FindPicture } from "./pictures.ts"

/**
 * Whether nobody can see what changed in a story, because its approved picture isn't on this computer. Accepting the story
 * by name in the terminal settles it.
 */
export async function isUncompared(result: StoryResult, findPicture: FindPicture): Promise<boolean> {
  const { decisions, outcome } = result

  return (
    canReview(result, "image") &&
    outcome.status === "captured" &&
    outcome.visual.status === "changed" &&
    decisions.image !== "accepted" &&
    (await findPicture(outcome.visual.baseline, "")) === null
  )
}
