/** A pull request, and its page at the service. */
export interface PullRequestLink {
  title: string
  number: number
  url: string
}

/** One text file for the main branch, on a branch of its own. */
export interface Proposal {
  /** Only Refracto writes to this branch, but people can add commits. */
  branch: string
  mainBranch: string
  path: string
  /** Gets the file as it is on the branch, where people may have changed it. Null when there is none. */
  write(this: void, existing: string | null): string
  /** Of the pull request, and of the commit. */
  title: string
  description: string
}

/**
 * "notAllowed" says that Refracto itself lacks a permission, which someone who runs the repository can give. "branchRefused"
 * says that the repository's rules are against a new branch, or against this change to it.
 */
export type ProposalResult = { kind: "branchRefused" | "notAllowed" } | { kind: "opened"; pullRequest: PullRequestLink }

/** Opens pull requests in one repository. The service names the token's owner as the one who did it. */
export interface Proposals {
  /** Returns the branch's open pull request, or null when it has none or Refracto may not look. */
  find(branch: string): Promise<PullRequestLink | null>
  /** Also brings an open pull request up to date. The commits of other people stay. */
  open(proposal: Proposal): Promise<ProposalResult>
}
