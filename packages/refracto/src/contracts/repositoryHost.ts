import type { BranchFiles } from "./branchFiles.ts"
import type { BranchPullRequest } from "./branchPullRequest.ts"
import type { Proposals } from "./proposals.ts"
import type { Repository } from "./repository.ts"
import type { RepositoryList } from "./repositoryList.ts"
import type { WorkflowRuns } from "./workflowRuns.ts"

/** Which repository someone means. */
export interface NamedRepository {
  /** Such as `ada/shop`. */
  path: string
  /**
   * The service's own ID, for whoever knows it. After a repository gets another name, someone else can take the old one, and
   * would get in without this.
   */
  id?: string
}

/** Knows one service that keeps repositories, such as GitHub. */
export interface RepositoryHost {
  /** The service's name, for messages to people. */
  name: string
  /**
   * Where it is, such as `github.com`. An organization's own server has another one, and its own IDs for repositories.
   */
  address: string
  /**
   * What the owner of this token may do in a repository. Returns "expired" when the service doesn't take the token any more, and
   * `null` when it isn't answering.
   */
  readAccess(token: string, repository: NamedRepository): Promise<RepositoryAccess | "expired" | null>
  /**
   * Returns the repository of the run that sent this proof, or null when the proof isn't real, is too old, or is for another
   * server than `audience`. Rejects when it can't be read or the service isn't answering.
   */
  checkProof(this: void, proof: string, audience: string, purpose?: "capture" | "publish"): Promise<Repository | null>
  /** Opens a repository's files. The service checks what the token's owner may do, and names them in each commit. */
  files(token: string, repository: string): BranchFiles
  /** Opens pull requests in a repository, in the name of the token's owner. */
  proposals(token: string, repository: string): Proposals
  /**
   * Finds the pull request of each of these branches, the open one if there is one, and otherwise the newest. Leaves out branches
   * that never had one. Rejects when the service isn't answering, or when the token's owner can't see them.
   */
  findPullRequests(
    token: string,
    repository: string,
    branches: readonly string[]
  ): Promise<ReadonlyMap<string, BranchPullRequest>>
  /** Starts runs in a repository, in the name of the token's owner. */
  workflowRuns(token: string, repository: string): WorkflowRuns
  /** Finds and reads what the token's owner can see. */
  repositories(token: string): RepositoryList
}

export interface RepositoryAccess {
  canRead: boolean
  canPush: boolean
  /**
   * Everyone can read a repository that isn't, so reading that one says nothing about a person. One that a whole
   * organization can read counts as private. Anything unknown doesn't.
   */
  isPrivate: boolean
}
