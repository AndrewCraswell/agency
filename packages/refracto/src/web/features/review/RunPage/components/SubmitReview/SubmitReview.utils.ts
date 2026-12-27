import type { Reviewer, RunSummary } from "../../../../../../review/model.ts"
import type { RequestProblem } from "../../../../../shared/api/describeError.ts"
import { firstNameOf, joinNames } from "../../../../../shared/names.ts"

export const NOT_SENT = "Your review wasn’t sent."

type ReviewedRun = Pick<RunSummary, "author" | "neededApprovals" | "pullRequest" | "reviewers">

/** What everyone else said so far. Only required people can hold up a run, but every approval counts. */
export function findStanding({ reviewers, neededApprovals }: ReviewedRun, meId: string | undefined) {
  const others = reviewers.filter(({ person }) => person.id !== meId)
  const required = others.filter(({ isOptional }) => !isOptional)
  const approvals = others.filter(({ state }) => state === "approved").length

  return {
    /** Required people who asked for changes. */
    against: required.filter(({ state }) => state === "rejected"),
    /** Required people who haven't answered. */
    quiet: required.filter(({ state }) => state === "waiting"),
    /** How many approvals it still needs after this person's. */
    missingCount: Math.max(0, neededApprovals - 1 - approvals),
    isOptional: reviewers.some(({ person, isOptional }) => person.id === meId && isOptional)
  }
}

export type Standing = ReturnType<typeof findStanding>

/** Says what submitting leads to, or null when that goes without saying. */
export function describeNextStep(
  { pullRequest }: ReviewedRun,
  isRejecting: boolean,
  standing: Standing
): string | null {
  const { against, quiet, missingCount, isOptional } = standing

  if (!pullRequest) {
    return null
  }

  if (isRejecting) {
    return isOptional
      ? "You’re an optional reviewer, so the pull request can still merge."
      : "The pull request stays blocked until a new run is approved."
  }

  if (against.length > 0) {
    const names = nameFirst(against)

    return `${names} asked for changes, so the pull request waits until ${names} ${against.length === 1 ? "approves" : "approve"} too.`
  }

  if (quiet.length > 0) {
    return `Can merge once ${nameFirst(quiet)} ${quiet.length === 1 ? "approves" : "approve"} too.`
  }

  return missingCount > 0 ? "The pull request needs one more approval after yours." : null
}

/** Says what a submitted review did. */
export function describeResult(
  { author, pullRequest }: ReviewedRun,
  isRejecting: boolean,
  { against, quiet, missingCount }: Standing
) {
  if (isRejecting) {
    return {
      title: "Changes requested",
      body: pullRequest
        ? `${author?.name ?? "The author"} will see your note on the pull request.`
        : "Your note is saved with the run."
    }
  }

  if (!pullRequest) {
    return { title: "Run approved", body: "Its pictures are the new baseline." }
  }

  const waiting = [...against, ...quiet]

  if (waiting.length === 0 && missingCount === 0) {
    return { title: "Run approved", body: "The pull request can merge now." }
  }

  return { title: "Your approval is in", body: describeWaiting(waiting) }
}

/** Says why a review didn't arrive. Nobody has to decide anything again. */
export function describeSubmitProblem({ message, isAnswered }: Pick<RequestProblem, "isAnswered" | "message">): string {
  return isAnswered ? `${message} Your decisions are saved.` : "Your decisions are saved. Try again."
}

/** Says who a run still needs, for someone who already answered. */
export function describeWaiting(waiting: readonly Reviewer[]): string {
  return waiting.length > 0
    ? `Still waiting for ${joinNames(waiting.map(({ person }) => person.name))}.`
    : "It still needs one more approval."
}

function nameFirst(reviewers: readonly Reviewer[]): string {
  return joinNames(reviewers.map(({ person }) => firstNameOf(person.name)))
}
