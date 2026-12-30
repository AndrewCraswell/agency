import { pick } from "es-toolkit"
import type { IgnoreReasons, StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { DecisionRefusedError } from "../../decisionRefused.ts"
import type { ReviewDecision } from "../../engine/decisions.ts"
import { isFirstRun } from "../../engine/firstRun.ts"
import { hasFailedAccessibility, hasNewFailure, listNewViolations } from "../../engine/gate.ts"
import { everySlice, naming, readChanges, readNamed, someSlice } from "../../slicedRun.ts"
import type { ReviewSubmission, Verdict } from "../model.ts"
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
  run: SlicedRun,
  { verdicts, acceptedIssues, acceptsFailures = false }: ReviewSubmission,
  findPicture: FindPicture
): Promise<ReviewDecision[]> {
  if (acceptsFailures && !(await isFirst(run))) {
    throw new DecisionRefusedError("Only the first pictures of a project can be approved with stories that fail.")
  }

  const decisions: ReviewDecision[] = []

  const missing = new Map(
    Object.entries(verdicts).map(([storyId, byMode]) => [storyId, new Set(Object.keys(byMode))] as const)
  )

  // Only the first pictures can have failures to accept, and those can be anywhere in the run.
  const slices = acceptsFailures
    ? readChanges(run)
    : readNamed(naming(run, [...missing.keys(), ...Object.keys(acceptedIssues)]))

  for await (const [{ results }] of slices) {
    const approved = results.filter(({ mode, storyId }) => verdicts[storyId]?.[mode] === "approved")

    await Promise.all(
      approved.map((result) => checkApproval(result, acceptedIssues[result.storyId] ?? {}, findPicture))
    )

    for (const result of results) {
      const { mode, storyId } = result
      missing.get(storyId)?.delete(mode)
      decisions.push(...decideOn(result, verdicts[storyId]?.[mode] ?? null, acceptedIssues[storyId], acceptsFailures))
    }
  }

  for (const [storyId, modes] of missing) {
    for (const mode of modes) {
      throw new DecisionRefusedError(`This run has no story called ${storyId} in the mode ${mode}.`)
    }
  }

  return decisions
}

/** Whether these are the first pictures of a project. */
export const isFirst = async (run: SlicedRun): Promise<boolean> =>
  (await someSlice(run, ({ results }) => results.length > 0)) &&
  everySlice(run, (slice) => slice.results.length === 0 || isFirstRun(slice))

/** Saving leaves out what a screenshot has nothing to decide about, such as issues that it doesn't have. */
function decideOn(
  result: StoryResult,
  verdict: Verdict | null,
  accepted: Readonly<Record<string, string>> | undefined,
  acceptsFailures: boolean
): ReviewDecision[] {
  const { key } = result

  const failure: ReviewDecision[] =
    acceptsFailures && hasNewFailure(result) ? [{ key, part: "failure", decision: "accepted" }] : []

  if (verdict === "approved") {
    return [{ key, part: "image", decision: "accepted" }, ignoreNewViolations(result, accepted ?? {}), ...failure]
  }

  if (verdict === "rejected") {
    return [{ key, part: "image", decision: "rejected" }, { key, part: "violations", decision: "rejected" }, ...failure]
  }

  // Ignoring all new issues of a picture is a decision of its own. It doesn't approve the picture, which can look the same,
  // be flaky, or still wait for someone.
  return accepted && !hasOpenIssue(result, accepted) ? [ignoreNewViolations(result, accepted), ...failure] : failure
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
