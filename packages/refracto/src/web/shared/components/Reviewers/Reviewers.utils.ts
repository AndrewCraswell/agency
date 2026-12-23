import { sortBy } from "es-toolkit"
import type { Reviewer, RunSummary } from "../../../../review/model.ts"
import { inSentence } from "../../format.ts"

/** What needs action first: whoever asked for changes, then this person, then everyone who hasn't answered. */
export function sortReviewers(reviewers: readonly Reviewer[], meId: string | undefined): readonly Reviewer[] {
  return sortBy(reviewers, [
    ({ state, person }) => {
      if (state === "rejected") {
        return 0
      }

      if (state === "approved") {
        return 3
      }

      return person.id === meId ? 1 : 2
    }
  ])
}

export function countAnswers({ reviewers }: Pick<RunSummary, "reviewers">): number {
  return reviewers.filter(({ state }) => state !== "waiting").length
}

/** Says where a review stands, such as "Approved yesterday". `ageOf` words the time. */
export function describeAnswer(
  { state, answeredAt, person }: Reviewer,
  meId: string | undefined,
  ageOf: (time: string) => string
): string {
  const age = answeredAt ? ` ${inSentence(ageOf(answeredAt))}` : ""

  if (state === "approved") {
    return `Approved${age}`
  }

  if (state === "rejected") {
    return `Asked for changes${age}`
  }

  return person.id === meId ? "Your turn" : "Not reviewed yet"
}

/** Everyone at once, for people who can't see the pictures. */
export function describeReviewers(
  reviewers: readonly Reviewer[],
  meId: string | undefined,
  ageOf: (time: string) => string
): string {
  const each = sortReviewers(reviewers, meId).map((reviewer) => {
    const { person, isOptional } = reviewer
    const name = person.id === meId ? "You" : person.name

    return `${name}, ${isOptional ? "optional, " : ""}${describeAnswer(reviewer, meId, ageOf).toLowerCase()}`
  })

  return `Reviewers: ${each.join("; ")}`
}
