import { pick } from "es-toolkit"
import type { IgnoreReasons, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { DecisionRefusedError } from "../../decisionRefused.ts"
import type { ReviewDecision } from "../../engine/decisions.ts"
import { isFirstRun } from "../../engine/firstRun.ts"
import { hasFailedAccessibility, hasNewFailure, listNewViolations } from "../../engine/gate.ts"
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
  { verdicts, acceptedIssues, acceptsFailures = false }: ReviewSubmission,
  findPicture: FindPicture
): Promise<ReviewDecision[]> {
  if (acceptsFailures && !isFirstRun(run)) {
    throw new DecisionRefusedError("Only the first pictures of a project can be approved with stories that fail.")
  }

  const byStory = Map.groupBy(run.results, ({ storyId }) => storyId)

  const decided = Object.entries(verdicts).flatMap(([storyId, byMode]) =>
    Object.entries(byMode).map(([mode, verdict]) => ({
      verdict,
      result: findResult(byStory.get(storyId), storyId, mode)
    }))
  )

  await Promise.all(
    decided
      .filter(({ verdict }) => verdict === "approved")
      .map(({ result }) => checkApproval(result, acceptedIssues[result.storyId] ?? {}, findPicture))
  )

  // Ignoring all new issues of a picture is a decision of its own. It doesn't approve the picture, which can look the same,
  // be flaky, or still wait for someone.
  const settled = run.results.filter((result) => {
    const accepted = acceptedIssues[result.storyId]

    return accepted && !verdicts[result.storyId]?.[result.mode] && !hasOpenIssue(result, accepted)
  })

  const failures = acceptsFailures ? run.results.filter(hasNewFailure) : []

  const ignoreIssues = (result: StoryResult) => ignoreNewViolations(result, acceptedIssues[result.storyId] ?? {})

  // Saving leaves out what a screenshot has nothing to decide about, such as issues that it doesn't have.
  return [
    ...decided.flatMap(({ verdict, result }): ReviewDecision[] =>
      verdict === "approved"
        ? [{ key: result.key, part: "image", decision: "accepted" }, ignoreIssues(result)]
        : [
            { key: result.key, part: "image", decision: "rejected" },
            { key: result.key, part: "violations", decision: "rejected" }
          ]
    ),
    ...settled.map(ignoreIssues),
    ...failures.map(({ key }): ReviewDecision => ({ key, part: "failure", decision: "accepted" }))
  ]
}

function findResult(results: readonly StoryResult[] | undefined, storyId: string, mode: string): StoryResult {
  const result = results?.find((candidate) => candidate.mode === mode)

  if (!result) {
    throw new DecisionRefusedError(`This run has no story called ${storyId} in the mode ${mode}.`)
  }

  return result
}

/** The app gives one reason for all modes of a story, so this leaves out the rules that aren't new in this mode. */
function ignoreNewViolations(result: StoryResult, reasons: IgnoreReasons): ReviewDecision {
  const rules = listNewViolations(result).map(({ rule }) => rule)

  return { key: result.key, part: "violations", decision: "accepted", reasons: pick(reasons, rules) }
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
    throw new DecisionRefusedError(`${label} failed, so it can’t be approved.`)
  }

  if (hasOpenIssue(result, accepted)) {
    throw new DecisionRefusedError(
      `${label} has a new accessibility issue. Ignore it with a reason, or reject the story.`
    )
  }

  if (await isUncompared(result, findPicture)) {
    throw new DecisionRefusedError(`${label} can’t be approved, because its approved picture isn’t on this computer.`)
  }
}
