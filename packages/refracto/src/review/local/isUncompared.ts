import type { StoryResult } from "../../contracts/runRecord.ts"
import type { FindPicture } from "./pictures.ts"

/**
 * Whether nobody can see what changed in a story, because its approved picture isn't on this computer. Accepting the story
 * by name in the terminal settles it.
 */
export async function isUncompared({ decisions, outcome }: StoryResult, findPicture: FindPicture): Promise<boolean> {
  return (
    outcome.status === "captured" &&
    outcome.visual.status === "changed" &&
    decisions.image !== "accepted" &&
    (await findPicture(outcome.visual.baseline, "")) === null
  )
}
