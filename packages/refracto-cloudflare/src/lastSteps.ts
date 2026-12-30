import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { isOnMain } from "@better-apps/refracto/engine/mainBranch"
import type { BriefStore, RunBrief } from "@better-apps/refracto/review/briefStore"
import { findNewestOnMain, listBriefs } from "@better-apps/refracto/review/local/listBriefs"
import type { LastSteps, ProjectAudience } from "@better-apps/refracto/review/model"
import { ReviewRefusedError } from "@better-apps/refracto/review/reviewRefused"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import type { ProjectAccess } from "./projectAccess.ts"
import type { Reviewer } from "./signIn.ts"

/** The first pictures of a project are only among these while it is new. */
const MOST_READ = 10

export interface LastStepsPlace {
  /** What the project's address ends with. */
  address: string
  repository: string
  folder: string
  host: Pick<RepositoryHost, "address" | "repositories">
  access: Pick<ProjectAccess, "canReview">
  audience: () => Promise<ProjectAudience>
  briefs: Pick<BriefStore, "find">
}

/** Says what is left once a project has its first pictures. The repository is read with the person's own account. */
export async function readLastSteps(place: LastStepsPlace, reviewer: Reviewer): Promise<LastSteps | null> {
  const { address, repository, folder, host, access, audience, briefs } = place
  const permission = await access.canReview(reviewer)

  if (!permission.isGranted) {
    throw permission.reason
      ? new ReviewRefusedError(permission.reason, permission.message)
      : new Error(permission.message)
  }

  const recent = await listBriefs(briefs, MOST_READ)
  const token = await reviewer.accounts.get(host.address)?.findToken()

  if (!recent[0] || !token) {
    return null
  }

  const repositories = host.repositories(token)
  const { url, mainBranch, canAdminister } = await repositories.findPlace(repository)

  const [[workflowFile = null], requiredChecks, whoCanOpen, onMain] = await Promise.all([
    repositories.openFiles(repository).read([WORKFLOW_PATH]),
    repositories.listRequiredChecks(repository, mainBranch),
    audience(),
    recent.find(isOnMain) ?? findNewestOnMain(briefs)
  ])

  const start = recent.findLast(({ firstPictures }) => firstPictures?.isApproved)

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
    hasRunOnMain: onMain !== null,
    requiredChecks,
    canRequireChecks: canAdminister,
    audience: whoCanOpen
  }
}

function findApproval(
  recent: readonly RunBrief[],
  start: RunBrief | undefined,
  { email }: Reviewer
): LastSteps["approval"] {
  if (start) {
    const approval = start.firstPictures?.approval

    return {
      by: approval?.reviewer?.name ?? null,
      isMe: approval?.reviewer?.email === email,
      at: approval?.submittedAt ?? null
    }
  }

  // A run that found approved pictures says that someone approved them, but not who or when.
  return recent.every(({ firstPictures }) => firstPictures) ? null : { by: null, isMe: false, at: null }
}
