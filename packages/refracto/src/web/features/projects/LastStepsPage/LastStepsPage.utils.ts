import { findJob, listJobIds } from "../../../../review/findJob.ts"
import type { LastSteps } from "../../../../review/model.ts"
import { nameJob } from "../../../../review/writeWorkflow.ts"

/** The last job of Refracto's own workflow. It fails while something waits for a review. */
const RESULT = "Result"

export interface CheckState {
  /** What GitHub calls it, such as "design-system / Result". */
  name: string
  /** Whether the workflow is on the main branch. */
  isMerged: boolean
  /** Whether nothing gets into the main branch without it. */
  isRequired: boolean
}

export function describeCheck(steps: LastSteps): CheckState {
  const { workflowFile, address, folder, requiredChecks } = steps
  const job = workflowFile === null ? null : findJob(workflowFile, address)
  // Until then, it is the name that Refracto writes into the file.
  const name = `${job ?? nameJob(folder, workflowFile === null ? [] : listJobIds(workflowFile))} / ${RESULT}`

  return { name, isMerged: job !== null, isRequired: job !== null && requiredChecks.includes(name) }
}

/**
 * Whether a change could still be merged without a review. A project that has runs on main without this workflow has one of its
 * own, and nobody can tell what its check is called.
 */
export function blocksNothing(steps: LastSteps): boolean {
  const { isMerged, isRequired } = describeCheck(steps)

  return steps.approval !== null && !isRequired && (isMerged || !steps.hasRunOnMain)
}

/** Where someone finds the pull request of a branch, while nobody knows its number. */
export function pullRequestUrl({ pullRequest, repositoryUrl, branch }: LastSteps): string {
  return pullRequest?.url ?? `${repositoryUrl}/pulls?${new URLSearchParams({ q: `is:pr head:${branch}` })}`
}

export const branchRulesUrl = ({ repositoryUrl }: LastSteps) => `${repositoryUrl}/settings/rules`

/** What someone sends to a person who can change the rules of the repository. */
export function askForCheck(check: string, { mainBranch, repository }: LastSteps): string {
  return `Could you make “${check}” a required check on ${mainBranch} in ${repository}? Then no visual change gets merged before someone has looked at it.`
}
