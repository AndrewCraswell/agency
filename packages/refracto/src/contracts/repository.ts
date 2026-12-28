/** A repository, wherever it is kept. */
export interface Repository {
  /** The host's address, such as `github.com`. An organization's own server has another one, and its own IDs. */
  host: string
  /** The host's own ID. It stays the same when the repository gets another name. */
  id: string
  /** Its name there, such as `ada/shop`. */
  path: string
}
