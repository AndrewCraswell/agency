import type { Change } from "../../../../../../review/model.ts"

/** Says why someone can't mark a story, or returns null when they can. The mark needs an approved picture to go with. */
export function describeFlakyProblem({ status }: Change): string | null {
  if (status === "new") {
    return "A new story can’t be flaky yet"
  }

  return status === "removed" ? "A removed story can’t be flaky" : null
}
