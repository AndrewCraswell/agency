/**
 * Finds the repositories that a person can use at one service, such as GitHub. Everything here rejects with an
 * `ExpiredConnectionError` when the service doesn't take the person's token any more.
 */
export interface RepositoryList {
  /** The accounts that let Refracto in and that the person can see, such as their organization's. */
  listAccounts(): Promise<RepositoryAccount[]>
  /** An account's repositories that the person can see, with the newest changes first. */
  listRepositories(accountId: string): Promise<ListedRepository[]>
  /** Opens the main branch of a repository, such as `ada/shop`. */
  openFiles(repository: string): RepositoryFiles
  /** The names of the checks that a change needs before it gets into this branch. */
  listRequiredChecks(repository: string, branch: string): Promise<string[]>
  /** Says which repository this is, where it is, and what its main branch is called. */
  findPlace(repository: string): Promise<RepositoryPlace>
  /**
   * Counts how often something reached one of the repository's branches in the last month. That is also a merge, or a new
   * branch. Rejects when there are too many to count.
   */
  countPushes(repository: string): Promise<number>
}

export interface RepositoryAccount {
  id: string
  name: string
  pictureUrl: string
  /** Where someone lets Refracto into more of the account's repositories. */
  settingsUrl: string
}

export interface ListedRepository {
  /** Stays the same when the repository gets another name. */
  id: string
  /** The owner and the name, such as `ada/shop`. */
  path: string
  /** Its page at the service. */
  url: string
  /** Null when nobody has pushed anything yet. */
  changedAt: string | null
  canPush: boolean
}

export interface RepositoryPlace {
  /** Stays the same when the repository gets another name. */
  id: string
  /** The owner and the name as the service writes them, such as `ada/shop`. */
  path: string
  /** Its page at the service. */
  url: string
  mainBranch: string
  /** Whether the person may change its files. */
  canPush: boolean
  /** Whether the person can change what its branches need. */
  canAdminister: boolean
}

/** The files on a repository's main branch. */
export interface RepositoryFiles {
  /** The paths of all files, such as `apps/shop/package.json`. */
  list(): Promise<string[]>
  /** Returns each file's text in the same order, and null for a file that is missing or isn't text. */
  read(paths: readonly string[]): Promise<(string | null)[]>
}
