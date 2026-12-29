import { DecisionRefusedError } from "@better-apps/refracto/decisionRefused"
import type { AskedReviewer, ReviewerStore } from "@better-apps/refracto/review/reviewerStore"

/** Keeps who was asked to review a run the way the dashboard does, for one test. Everyone sees the same list. */
export function memoryReviewers(names: Readonly<Record<string, string>>, viewers: readonly string[] = []) {
  const asked = new Map<string, AskedReviewer>()

  /** Opens it for one person. */
  return (myId: string): ReviewerStore => {
    const nameOf = (id: string) => names[id] ?? id

    return {
      myId,
      list: async (runs) => new Map(runs.map(({ id }) => [id, [...asked.values()]])),
      async check(personId) {
        if (viewers.includes(personId)) {
          throw new DecisionRefusedError(`${nameOf(personId)} can only look at this project.`)
        }
      },
      async save(_, { personIds, isOptional }) {
        for (const personId of personIds) {
          asked.set(personId, {
            personId,
            name: nameOf(personId),
            isOptional,
            askedBy: asked.get(personId)?.askedBy ?? { id: myId, name: nameOf(myId) }
          })
        }
      },
      async remove(_, personIds) {
        personIds.forEach((personId) => asked.delete(personId))
      },
      checkApprover: async () => Promise.resolve()
    }
  }
}
