/** A file on a branch. */
export interface BranchFile {
  /** Starts at the repository's root, such as `apps/shop/.refracto/baselines/linux-a.json`. */
  path: string
  /** Names this content of the file, in the host's own way. It changes with every commit that changes the file. */
  version: string
}

export interface FileCommit {
  branch: string
  path: string
  text: string
  message: string
  /** The version that the change started from, or null for a new file. */
  replaces: string | null
}

/** `reason` is the host's own explanation, for when trying again doesn't help. */
export type CommitResult = { isSaved: true; commit: string } | { isSaved: false; reason: string }

/**
 * Reads and commits text files in one repository. This is all that a host's adapter needs for baselines. The rules about
 * approvals are the same for every host, and `gitBaselines` has them.
 */
export interface BranchFiles {
  /** Lists what a folder holds, one level deep. Returns nothing if the branch doesn't have the folder. */
  list(branch: string, folder: string): Promise<readonly BranchFile[]>
  /** Returns the listed version, even if the file has changed since. */
  read(file: BranchFile): Promise<string>
  /** Finds the ID of the branch's newest commit, or null if there is no such branch. */
  findNewestCommit(branch: string): Promise<string | null>
  /** Saves nothing if the file no longer has the version in `replaces`. Rejects if the host refuses for another reason. */
  commit(change: FileCommit): Promise<CommitResult>
}
