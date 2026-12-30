import { uniqBy } from "es-toolkit"
import { leadShot } from "../../review/leadShot.ts"
import type { Change } from "../../review/model.ts"

/** Picks one story for every picture that looks different, so that a few examples say as much as possible. */
export function pickDifferent(changes: readonly Change[]): readonly Change[] {
  return uniqBy(changes, (change) => {
    const shot = leadShot(change)

    return (shot?.after ?? shot?.before)?.url ?? change.id
  })
}
