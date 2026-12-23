import { uniqBy } from "es-toolkit"
import type { Change } from "../../review/model.ts"
import { leadShot } from "./state/review.ts"

/** Picks one story for every picture that looks different, so that a few examples say as much as possible. */
export function pickDifferent(changes: readonly Change[]): readonly Change[] {
  return uniqBy(changes, (change) => {
    const shot = leadShot(change)

    return (shot?.after ?? shot?.before)?.url ?? change.id
  })
}
