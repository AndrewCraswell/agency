import { omit, orderBy, uniqBy } from "es-toolkit"
import type { Decision, RunRecord, RunReview, StoryResult } from "../../contracts/runRecord.ts"
import type { Gatherer } from "../../slicedRun.ts"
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
export function gatherApprovals({ answers, earlyApprovals = [], review }: RunRecord): Gatherer<readonly RunReview[]> {
  let isAccepted = false
  let isRejected = false
  let isHeld = false

  /**
   * Whether the review approved anything itself. A run also keeps what someone else approved before. But once something is
   * rejected, it marks what the review approved, because that has to wait.
   */
  const approvesSomething = () => (isRejected ? isHeld : isAccepted)

  return {
    add({ results }) {
      isAccepted ||= results.some((result) => hasDecision(result, "accepted"))
      isRejected ||= results.some((result) => hasDecision(result, "rejected"))
      isHeld ||= results.some(({ heldApprovals = [] }) => heldApprovals.length > 0)
    },
    finish() {
      if (answers) {
        return [
          ...earlyApprovals,
          ...answers.flatMap((answer) => (answer.verdict === "approved" ? [omit(answer, ["decisions"])] : []))
        ]
      }

      return review && approvesSomething() ? [...earlyApprovals, review] : earlyApprovals
    }
  }
}

const hasDecision = ({ decisions }: StoryResult, decision: Decision) =>
  decisions.image === decision || decisions.violations === decision
