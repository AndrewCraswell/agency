import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { ReviewDecision } from "../../engine/decisions.ts"
import { canReview, hasFailedAccessibility, hasNewFailure, type ReviewPart } from "../../engine/gate.ts"
import type { ReviewSubmission } from "../model.ts"
import { describeIssues } from "./describeIssues.ts"
import { describeStory } from "./describeStory.ts"
import { isUncompared } from "./isUncompared.ts"
import type { FindPicture } from "./pictures.ts"

/**
 * Turns a review from the app into decisions on each of a story's screenshots. It refuses what the gate won't pass, and
 * a change that nobody could compare.
 */
export async function toDecisions(
  run: RunRecord,
  { verdicts, acceptedIssues }: ReviewSubmission,
  findPicture: FindPicture
): Promise<ReviewDecision[]> {
  const resultsOf = (storyId: string) => run.results.filter((result) => result.storyId === storyId)
  const stories = Object.entries(verdicts).map(([storyId, verdict]) => ({
    storyId,
    verdict,
    results: resultsOf(storyId)
  }))

  await Promise.all(
    stories
      .filter(({ verdict }) => verdict === "approved")
      .map(({ storyId, results }) => checkApproval(storyId, results, acceptedIssues[storyId] ?? {}, findPicture))
  )

  // A flaky story whose new issues are all accepted needs no verdict, and its picture isn't approved with them.
  const settled = Object.entries(acceptedIssues)
    .filter(([storyId]) => !verdicts[storyId])
    .map(([storyId, accepted]) => ({ results: resultsOf(storyId), accepted }))
    .filter(({ results, accepted }) => results.some(({ isFlaky }) => isFlaky) && !hasOpenIssue(results, accepted))

  return [
    ...stories.flatMap(({ verdict, results }) =>
      decide(results, ["image", "violations"], verdict === "approved" ? "accepted" : "rejected")
    ),
    ...settled.flatMap(({ results }) => decide(results, ["violations"], "accepted"))
  ]
}

function decide(
  results: readonly StoryResult[],
  parts: readonly ReviewPart[],
  decision: ReviewDecision["decision"]
): ReviewDecision[] {
  return results.flatMap((result) =>
    parts.filter((part) => canReview(result, part)).map((part) => ({ key: result.key, part, decision }))
  )
}

function hasOpenIssue(results: readonly StoryResult[], accepted: Readonly<Record<string, string>>): boolean {
  return describeIssues(results).some(({ id, isNew, isAccepted }) => isNew && !isAccepted && !accepted[id])
}

async function checkApproval(
  storyId: string,
  results: readonly StoryResult[],
  accepted: Readonly<Record<string, string>>,
  findPicture: FindPicture
): Promise<void> {
  const [first] = results

  if (!first) {
    throw new Error(`This run has no story called ${storyId}.`)
  }

  const label = `${describeStory(first).component} ${first.name}`

  if (results.some((result) => hasNewFailure(result) || hasFailedAccessibility(result))) {
    throw new Error(`${label} failed, so it can’t be approved.`)
  }

  if (hasOpenIssue(results, accepted)) {
    throw new Error(`${label} has a new accessibility issue. Ignore it with a reason, or reject the story.`)
  }

  if ((await Promise.all(results.map((result) => isUncompared(result, findPicture)))).includes(true)) {
    throw new Error(`${label} can’t be approved, because its approved picture isn’t on this computer.`)
  }
}
