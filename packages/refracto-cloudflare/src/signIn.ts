/** Someone who signed in. */
export interface Reviewer {
  name: string
  email: string
  /** Their own key to the repository. It says what they may do there, and their approvals are committed with it. */
  token: string
}

/** Finds out who someone is. What they may do is up to `ProjectAccess`. */
export interface SignIn {
  /** Sends someone away to sign in. They come back to the page that they asked for. */
  start(request: Request): Promise<Response>
  /** Answers the addresses under `/auth/`, where people come back to. */
  finish(request: Request): Promise<Response>
  findReviewer(request: Request): Promise<Reviewer | null>
}
