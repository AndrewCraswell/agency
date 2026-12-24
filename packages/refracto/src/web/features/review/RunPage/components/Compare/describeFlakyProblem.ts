import type { Change } from "../../../../../../review/model.ts"
import { canBeFlaky } from "../../../../../../review/verdicts.ts"

/** Says why someone can't mark a story, or returns null when they can. The mark needs an approved picture to go with. */
export function describeFlakyProblem({ shots }: Change): string | null {
  if (shots.some(canBeFlaky)) {
    return null
  }

  return shots.every(({ isRemoved }) => isRemoved) ? "A removed story can’t be flaky" : "A new story can’t be flaky yet"
}
