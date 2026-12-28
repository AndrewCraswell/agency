import type { RunStore } from "@better-apps/refracto/contracts/recordStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { isFirstRun } from "@better-apps/refracto/engine/firstRun"
import { isOnMain } from "@better-apps/refracto/engine/mainBranch"
import { listFullRuns } from "@better-apps/refracto/review/local/listFullRuns"
import type { LastSteps, ProjectAudience } from "@better-apps/refracto/review/model"
import { ReviewRefusedError } from "@better-apps/refracto/review/reviewRefused"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import type { ProjectAccess } from "./projectAccess.ts"
import type { Reviewer } from "./signIn.ts"

/** Each run is read as a whole, so this is few. The first pictures of a project are only among them while it is new. */
const MOST_READ = 10

export interface LastStepsPlace {
  /** What the project's address ends with. */
  address: string
  repository: string
  folder: string
  host: Pick<RepositoryHost, "address" | "repositories">
  access: Pick<ProjectAccess, "canReview">
  audience: () => Promise<ProjectAudience>
  runs: Pick<RunStore, "listRuns">
}

/** Says what is left once a project has its first pictures. The repository is read with the person's own account. */
export async function readLastSteps(place: LastStepsPlace, reviewer: Reviewer): Promise<LastSteps | null> {
  const { address, repository, folder, host, access, audience, runs } = place
  const permission = await access.canReview(reviewer)

  if (!permission.isGranted) {
    throw permission.reason
      ? new ReviewRefusedError(permission.reason, permission.message)
      : new Error(permission.message)
  }

  const recent = await listFullRuns(runs, MOST_READ)
  const token = await reviewer.accounts.get(host.address)?.findToken()

  if (!recent[0] || !token) {
    return null
  }

  const repositories = host.repositories(token)
  const { url, mainBranch, canAdminister } = await repositories.findPlace(repository)

  const [[workflowFile = null], requiredChecks, whoCanOpen] = await Promise.all([
    repositories.openFiles(repository).read([WORKFLOW_PATH]),
    repositories.listRequiredChecks(repository, mainBranch),
    audience()
  ])

  const start = recent.findLast(hasFirstPictures)

  return {
    approval: findApproval(recent, start, reviewer),
    repository,
    repositoryUrl: url,
    folder,
    mainBranch,
    branch: (start ?? recent[0]).branch,
    pullRequest: null,
    merge: null,
    address,
    workflowFile,
    hasRunOnMain: recent.some(isOnMain),
    requiredChecks,
    canRequireChecks: canAdminister,
    audience: whoCanOpen
  }
}

/** The run where someone approved what the project starts with. What a review holds back isn't approved yet. */
const hasFirstPictures = (run: RunRecord) =>
  isFirstRun(run) &&
  run.results.some(
    ({ decisions, heldApprovals }) => decisions.image === "accepted" && !heldApprovals?.includes("image")
  )

function findApproval(
  recent: readonly RunRecord[],
  start: RunRecord | undefined,
  { email }: Reviewer
): LastSteps["approval"] {
  if (start) {
    // The first approval counts, also when something was left open for the review.
    const approval = start.earlyApprovals?.[0] ?? start.review

    return {
      by: approval?.reviewer?.name ?? null,
      isMe: approval?.reviewer?.email === email,
      at: approval?.submittedAt ?? null
    }
  }

  // A run that found approved pictures says that someone approved them, but not who or when.
  return recent.every(isFirstRun) ? null : { by: null, isMe: false, at: null }
}
