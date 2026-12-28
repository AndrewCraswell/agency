import { orderBy, uniqBy } from "es-toolkit"
import type { RunRecord, RunReview, StoryResult } from "../../contracts/runRecord.ts"
import type { Approver, Person } from "../model.ts"
import { describePerson } from "./describeRun.ts"

/** Lists everyone but this person who approved something in these runs, with their last approval. The last one comes first. */
export function listPastApprovers(runs: readonly RunRecord[], me: Person): readonly Approver[] {
  const approvals = runs.flatMap(listApprovals).flatMap(({ reviewer, submittedAt }) => {
    const person = reviewer && describePerson(reviewer)

    return person && person.id !== me.id ? [{ person, approvedAt: submittedAt }] : []
  })

  return uniqBy(orderBy(approvals, [({ approvedAt }) => Date.parse(approvedAt)], ["desc"]), ({ person }) => person.id)
}

/** A review that rejects everything says nothing about who can approve. */
function listApprovals({ earlyApprovals = [], review, results }: RunRecord): readonly RunReview[] {
  return review && results.some(hasApproval) ? [...earlyApprovals, review] : earlyApprovals
}

const hasApproval = ({ decisions }: StoryResult) =>
  decisions.image === "accepted" || decisions.violations === "accepted"
