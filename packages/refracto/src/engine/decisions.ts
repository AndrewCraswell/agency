import type { BaselineChange, BaselineEntry } from "../contracts/baselines.ts"
import type { Decision, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { countViolations } from "./accessibility.ts"
import { needsReview, type ReviewPart } from "./gate.ts"

export interface ReviewDecision {
  key: string
  part: ReviewPart
  decision: Decision
}

/** Records review decisions, and lists the baseline changes that follow from them. */
export function applyDecisions(
  run: RunRecord,
  decisions: readonly ReviewDecision[]
): { run: RunRecord; changes: BaselineChange[] } {
  const changes: BaselineChange[] = []

  const results = run.results.map((result) => {
    const relevant = decisions.filter(({ key, part }) => key === result.key && needsReview(result, part))

    if (relevant.length === 0) {
      return result
    }

    const decided = relevant.reduce<StoryResult>(
      (current, { part, decision }) => ({ ...current, decisions: { ...current.decisions, [part]: decision } }),
      result
    )
    const from = approvedEntry(result)
    const to = approvedEntry(decided)

    if (JSON.stringify(from) !== JSON.stringify(to)) {
      changes.push({ key: result.key, from, to })
    }

    return decided
  })

  return { run: { ...run, results }, changes }
}

/** Whether a new story looks the way it did in the project's previous environment. */
export function looksLikePrevious({ outcome }: StoryResult): boolean {
  return (
    outcome.status === "captured" &&
    outcome.visual.status === "new" &&
    outcome.visual.previous?.comparison.status === "same"
  )
}

/** Works out the baseline that follows from a result's decisions so far. */
function approvedEntry({ baseline, decisions, outcome }: StoryResult): BaselineEntry | null {
  if (outcome.status === "failed") {
    return baseline
  }

  if (outcome.status === "removed") {
    return decisions.image === "accepted" ? null : baseline
  }

  const { accessibility, visual } = outcome
  const image = decisions.image === "accepted" ? visual.image : (baseline?.image ?? null)

  if (accessibility.status === "checked" && decisions.violations === "accepted") {
    return { image, violations: countViolations(accessibility.violations) }
  }

  if (!baseline && image === null) {
    return null
  }

  // Violations accepted before a browser upgrade stay accepted once the story's new image is.
  const carriedOver = accessibility.status === "checked" ? accessibility.accepted : {}

  return { image, violations: baseline?.violations ?? carriedOver }
}
