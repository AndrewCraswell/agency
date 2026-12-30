import type { StoryResult } from "../../contracts/runRecord.ts"
import { canReview } from "../../engine/gate.ts"
import { findComparedImage } from "../../engine/storedLook.ts"
import type { FindPicture } from "./pictures.ts"

/**
 * Whether nobody can see what changed in a story, because its approved picture isn't on this computer. Accepting the story
 * by name in the terminal settles it.
 */
export async function isUncompared(result: StoryResult, findPicture: FindPicture): Promise<boolean> {
  const image = findNeededImage(result)

  return image !== null && (await findPicture(image, "")) === null
}

/** Whether someone has to see the approved picture to decide about the story. */
export const needsPicture = (result: StoryResult): boolean => findNeededImage(result) !== null

/** The same with what the run knows about its pictures. */
export function lacksPicture(result: StoryResult, missing: ReadonlySet<string>): boolean {
  const image = findNeededImage(result)

  return image !== null && missing.has(image)
}

/** Finds the approved picture that someone has to compare the story with. */
function findNeededImage(result: StoryResult): string | null {
  const { baseline, decisions, outcome } = result

  return canReview(result, "image") &&
    outcome.status === "captured" &&
    outcome.visual.status === "changed" &&
    decisions.image !== "accepted"
    ? findComparedImage({ image: outcome.visual.baseline, ignored: baseline?.ignored })
    : null
}
