import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { ReviewDecision } from "../../engine/decisions.ts"
import { hasFailedAccessibility, hasNewFailure, needsReview } from "../../engine/gate.ts"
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
  const stories = Object.entries(verdicts).map(([storyId, verdict]) => ({
    storyId,
    verdict,
    results: run.results.filter((result) => result.storyId === storyId)
  }))

  await Promise.all(
    stories
      .filter(({ verdict }) => verdict === "approved")
      .map(({ storyId, results }) => checkApproval(storyId, results, acceptedIssues[storyId] ?? {}, findPicture))
  )

  return stories.flatMap(({ verdict, results }) =>
    results.flatMap((result) =>
      (["image", "violations"] as const)
        .filter((part) => needsReview(result, part))
        .map((part) => ({
          key: result.key,
          part,
          decision: verdict === "approved" ? ("accepted" as const) : ("rejected" as const)
        }))
    )
  )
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

  if (describeIssues(results).some(({ id, isNew, isAccepted }) => isNew && !isAccepted && !accepted[id])) {
    throw new Error(`${label} has a new accessibility issue. Accept it with a reason, or reject the story.`)
  }

  if ((await Promise.all(results.map((result) => isUncompared(result, findPicture)))).includes(true)) {
    throw new Error(`${label} can’t be approved, because its approved picture isn’t on this computer.`)
  }
}
