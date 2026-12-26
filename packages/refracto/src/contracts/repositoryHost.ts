import type { BranchFiles } from "./branchFiles.ts"
import type { Repository } from "./repository.ts"

/** Knows one service that keeps repositories, such as GitHub. */
export interface RepositoryHost {
  /** The service's name, for messages to people. */
  name: string
  /**
   * What the owner of this token may do in a repository, such as `ada/shop`. Returns `null` when the service isn't
   * answering.
   */
  readAccess(token: string, repository: string): Promise<RepositoryAccess | null>
  /**
   * Returns the repository of the run that sent this proof, or null when the proof isn't real, is too old, or is for another
   * server than `audience`. Rejects when it can't be read or the service isn't answering.
   */
  checkProof(proof: string, audience: string): Promise<Repository | null>
  /** Opens a repository's files. The service checks what the token's owner may do, and names them in each commit. */
  files(token: string, repository: string): BranchFiles
}

export interface RepositoryAccess {
  canRead: boolean
  canPush: boolean
}
