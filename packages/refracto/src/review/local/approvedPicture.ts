import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { Picture } from "../model.ts"
import { findChangedAreas } from "./describeChanges.ts"
import { backgroundOf } from "./describeMode.ts"
import { framePicture } from "./frameContent.ts"
import type { FindPicture } from "./pictures.ts"

export function isApprovedChange({ outcome, decisions }: StoryResult): boolean {
  return outcome.status === "captured" && outcome.visual.status !== "unchanged" && decisions.image === "accepted"
}

/** Finds how a story looks once the decisions made so far are applied. A new story has only one picture to show. */
export function findApprovedImage(result: StoryResult): string | null {
  const { baseline, outcome } = result

  if (outcome.status !== "captured") {
    return baseline?.image ?? null
  }

  return outcome.visual.status === "unchanged" || isApprovedChange(result)
    ? outcome.visual.image
    : (baseline?.image ?? outcome.visual.image)
}

export async function findApprovedPicture(
  run: RunRecord,
  result: StoryResult,
  findPicture: FindPicture
): Promise<Picture | null> {
  const image = findApprovedImage(result)
  const picture = image ? await findPicture(image, backgroundOf(run, result.mode)) : null

  return picture && framePicture(picture, result, findChangedAreas(result))
}
