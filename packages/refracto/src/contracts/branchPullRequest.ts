/** How the pull request of a branch is doing. */
export interface BranchPullRequest {
  number: number
  title: string
  isOpen: boolean
  /** When someone merged or closed it, or null while it's open. */
  closedAt: string | null
  /** The newest commit of the branch that it knows. */
  commit: string
}
