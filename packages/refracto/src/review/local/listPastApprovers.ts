import { omit, orderBy, uniqBy } from "es-toolkit"
import type { Decision, RunRecord, RunReview, StoryResult } from "../../contracts/runRecord.ts"
import type { Approver, Person } from "../model.ts"
import { describePerson } from "./describePerson.ts"

/** Lists everyone but this person who approved something, with their last approval. The last one comes first. */
export function listPastApprovers(reviews: readonly RunReview[], me: Person): readonly Approver[] {
  const approvals = reviews.flatMap(({ reviewer, submittedAt }) => {
    const person = reviewer && describePerson(reviewer)

    return person && person.id !== me.id ? [{ person, approvedAt: submittedAt }] : []
  })

  return uniqBy(orderBy(approvals, [({ approvedAt }) => Date.parse(approvedAt)], ["desc"]), ({ person }) => person.id)
}

/** Lists the reviews of a run that approved something, without what they decided about each picture. */
export function listApprovals({ answers, earlyApprovals = [], review, results }: RunRecord): readonly RunReview[] {
  if (answers) {
    return [
      ...earlyApprovals,
      ...answers.flatMap((answer) => (answer.verdict === "approved" ? [omit(answer, ["decisions"])] : []))
    ]
  }

  return review && approvesSomething(results) ? [...earlyApprovals, review] : earlyApprovals
}

/**
 * Whether the review approved anything itself. A run also keeps what someone else approved before. But once something is
 * rejected, it marks what the review approved, because that has to wait.
 */
function approvesSomething(results: readonly StoryResult[]): boolean {
  return results.some((result) => hasDecision(result, "rejected"))
    ? results.some(({ heldApprovals = [] }) => heldApprovals.length > 0)
    : results.some((result) => hasDecision(result, "accepted"))
}

const hasDecision = ({ decisions }: StoryResult, decision: Decision) =>
  decisions.image === decision || decisions.violations === decision
