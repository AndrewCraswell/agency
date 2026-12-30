export interface BranchCommit {
  branch: string
  /** The commit that the change started from. */
  parent: string
  /** The new content of each file by its path, or null to delete one that `parent` has. */
  files: ReadonlyMap<string, string | null>
  message: string
}

/** `reason` is the host's own explanation, for when trying again doesn't help. */
export type CommitResult = { isSaved: true; commit: string } | { isSaved: false; reason: string }

/**
 * Reads and commits text files in one repository. Every path starts at its root, such as `apps/shop/.refracto/checks.json`.
 * This is all that a host's adapter needs for baselines. The rules about approvals are the same for every host, and
 * `gitBaselines` has them.
 */
export interface BranchFiles {
  /** Finds the ID of the branch's newest commit, or null if there is no such branch. */
  findNewestCommit(branch: string): Promise<string | null>
  /**
   * Lists the names in a folder, one level deep. Returns nothing if the commit doesn't have the folder. Rejects if the host
   * leaves some out.
   */
  list(commit: string, folder: string): Promise<readonly string[]>
  /** Reads files in the order of their paths, with null for each one that the commit doesn't have. */
  read(commit: string, paths: readonly string[]): Promise<(string | null)[]>
  /**
   * Changes all the files in one commit. Saves nothing if the branch has a newer commit than `parent`. Rejects if the host
   * refuses for another reason, such as a file to delete that `parent` doesn't have.
   */
  commit(change: BranchCommit): Promise<CommitResult>
}
