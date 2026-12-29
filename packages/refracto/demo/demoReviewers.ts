import type { Reviewer, RunOutcome, Verdict } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { findPerson } from "./demoPeople.ts"

type ReviewerActions = Pick<ReviewSource, "remindReviewer" | "removeReviewers" | "setReviewers">

export interface DemoReviewers extends ReviewerActions {
  of: (runId: string) => readonly Reviewer[]
  /** Saves what someone said. Without a verdict, their turn starts again. */
  answer: (runId: string, personId: string, verdict: Verdict | null) => void
  /** What the run is now, after everyone who answered. */
  judge: (runId: string) => RunOutcome
}

/** Who looks at the demo's runs. `now` gives the time in the demo. */
export function createDemoReviewers(
  start: Readonly<Record<string, readonly Reviewer[]>>,
  now: () => string,
  neededApprovals: () => number
): DemoReviewers {
  const reviewers = new Map(Object.entries(start))
  const of = (runId: string) => reviewers.get(runId) ?? []

  function set(runId: string, personId: string, change: Partial<Reviewer>) {
    const isKnown = of(runId).some(({ person }) => person.id === personId)

    const asked: Reviewer = {
      person: findPerson(personId),
      state: "waiting",
      answeredAt: null,
      isOptional: false,
      reason: null
    }

    const list = isKnown ? of(runId) : [...of(runId), asked]
    reviewers.set(
      runId,
      list.map((reviewer) => (reviewer.person.id === personId ? { ...reviewer, ...change } : reviewer))
    )
  }

  return {
    of,
    answer: (runId, personId, verdict) =>
      set(runId, personId, { state: verdict ?? "waiting", answeredAt: verdict && now() }),
    judge(runId) {
      const required = of(runId).filter(({ isOptional }) => !isOptional)
      const approvals = of(runId).filter(({ state }) => state === "approved").length

      if (required.some(({ state }) => state === "waiting")) {
        return "review"
      }

      if (required.some(({ state }) => state === "rejected")) {
        return "rejected"
      }

      return approvals >= neededApprovals() ? "approved" : "review"
    },
    setReviewers: async (runId, { personIds, isOptional }) =>
      personIds.forEach((personId) => set(runId, personId, { isOptional })),
    async removeReviewers(runId, personIds) {
      reviewers.set(
        runId,
        of(runId).filter(({ person }) => !personIds.includes(person.id))
      )
    },
    remindReviewer: async () => undefined
  }
}
