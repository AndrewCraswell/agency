import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { ReviewDecision } from "../../engine/decisions.ts"
import { canReview, hasFailedAccessibility, hasNewFailure, needsReview, type ReviewPart } from "../../engine/gate.ts"
import type { ReviewSubmission } from "../model.ts"
import { isOpenIssue } from "../verdicts.ts"
import { describeIssues } from "./describeIssues.ts"
import { describeStory } from "./describeStory.ts"
import { isUncompared } from "./isUncompared.ts"
import type { FindPicture } from "./pictures.ts"

/**
 * Turns a review from the app into decisions on a run's screenshots. It refuses what the gate won't pass, and a change
 * that nobody could compare.
 */
export async function toDecisions(
  run: RunRecord,
  { verdicts, acceptedIssues }: ReviewSubmission,
  findPicture: FindPicture
): Promise<ReviewDecision[]> {
  const decided = Object.entries(verdicts).flatMap(([storyId, byMode]) =>
    Object.entries(byMode).map(([mode, verdict]) => ({ verdict, result: findResult(run, storyId, mode) }))
  )

  await Promise.all(
    decided
      .filter(({ verdict }) => verdict === "approved")
      .map(({ result }) => checkApproval(result, acceptedIssues[result.storyId] ?? {}, findPicture))
  )

  // A picture that nobody has to approve needs no verdict once its new issues are all accepted, and isn't approved with
  // them. That is one that looks the same, or a flaky one.
  const settled = run.results.filter((result) => {
    const accepted = acceptedIssues[result.storyId]

    return (
      accepted &&
      !verdicts[result.storyId]?.[result.mode] &&
      !needsReview(result, "image") &&
      !hasOpenIssue(result, accepted)
    )
  })

  return [
    ...decided.flatMap(({ verdict, result }) =>
      decide(result, ["image", "violations"], verdict === "approved" ? "accepted" : "rejected")
    ),
    ...settled.flatMap((result) => decide(result, ["violations"], "accepted"))
  ]
}

function findResult(run: RunRecord, storyId: string, mode: string): StoryResult {
  const result = run.results.find((candidate) => candidate.storyId === storyId && candidate.mode === mode)

  if (!result) {
    throw new Error(`This run has no story called ${storyId} in the mode ${mode}.`)
  }

  return result
}

function decide(
  result: StoryResult,
  parts: readonly ReviewPart[],
  decision: ReviewDecision["decision"]
): ReviewDecision[] {
  return parts.filter((part) => canReview(result, part)).map((part) => ({ key: result.key, part, decision }))
}

function hasOpenIssue(result: StoryResult, accepted: Readonly<Record<string, string>>): boolean {
  return describeIssues([result]).some((issue) => isOpenIssue(issue) && !accepted[issue.id])
}

async function checkApproval(
  result: StoryResult,
  accepted: Readonly<Record<string, string>>,
  findPicture: FindPicture
): Promise<void> {
  const label = `${describeStory(result).component} ${result.name}`

  if (hasNewFailure(result) || hasFailedAccessibility(result)) {
    throw new Error(`${label} failed, so it can’t be approved.`)
  }

  if (hasOpenIssue(result, accepted)) {
    throw new Error(`${label} has a new accessibility issue. Ignore it with a reason, or reject the story.`)
  }

  if (await isUncompared(result, findPicture)) {
    throw new Error(`${label} can’t be approved, because its approved picture isn’t on this computer.`)
  }
}
