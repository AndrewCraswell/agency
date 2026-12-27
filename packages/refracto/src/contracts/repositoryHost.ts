import type { BranchFiles } from "./branchFiles.ts"

/** Knows one service that keeps repositories, such as GitHub. */
export interface RepositoryHost {
  /** The service's name, for messages to people. */
  name: string
  /**
   * What the owner of this token may do in a repository, such as `ada/shop`. Returns `null` when the service isn't
   * answering.
   */
  readAccess(token: string, repository: string): Promise<RepositoryAccess | null>
  /** Opens a repository's files. The service checks what the token's owner may do, and names them in each commit. */
  files(token: string, repository: string): BranchFiles
}

export interface RepositoryAccess {
  canRead: boolean
  canPush: boolean
}
