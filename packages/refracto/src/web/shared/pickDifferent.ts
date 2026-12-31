import { uniqBy } from "es-toolkit"
import { leadShot } from "../../review/leadShot.ts"
import type { Change, StoryRow } from "../../review/model.ts"

/** Picks one story for every picture that looks different, so that a few examples say as much as possible. */
export function pickDifferent<T extends Change | StoryRow>(changes: readonly T[]): readonly T[] {
  return uniqBy(changes, (change) => {
    if ("picture" in change) {
      return change.picture?.url ?? change.id
    }

    const shot = leadShot(change)

    return (shot?.after ?? shot?.before)?.url ?? change.id
  })
}
