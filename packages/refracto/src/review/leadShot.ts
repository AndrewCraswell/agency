import type { Change, Shot } from "./model.ts"
import { canBeFlaky } from "./verdicts.ts"

/**
 * The mode that stands for a story: the one that nobody can compare, the first one to decide on, or else one with a picture
 * to show. A flaky story only waits for the modes that its mark doesn't cover.
 */
export function leadShot({ shots, flaky }: Change): Shot | null {
  const withPicture = shots.filter(({ after, before }) => after ?? before)
  const toDecide = withPicture.filter((shot) => shot.toDecide !== null)

  return (
    withPicture.find(isUncompared) ??
    toDecide.find((shot) => flaky && !canBeFlaky(shot)) ??
    toDecide.find(({ isChanged }) => isChanged) ??
    toDecide[0] ??
    withPicture.find(({ isChanged }) => isChanged) ??
    withPicture[0] ??
    shots[0] ??
    null
  )
}

/** Whether nobody can see what changed, because the approved picture is missing. */
export const isUncompared = ({ isUncompared: cannotCompare = false }: Pick<Shot, "isUncompared">): boolean =>
  cannotCompare
