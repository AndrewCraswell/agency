/** Someone who signed in. */
export interface Reviewer {
  /** Stays the same when their name or their address changes. */
  id: string
  name: string
  /** Theirs for sure. Nobody can sign in with an address that they haven't confirmed. */
  email: string
  /**
   * Their own key to the repository. It says what they may do there, and their approvals are committed with it. Null when
   * they signed in without the repository's host, such as with a code by email.
   */
  token: string | null
}

export interface Session {
  reviewer: Reviewer
  /** Goes back to the browser with the answer, because the old one has run out. */
  renewedCookie: string | null
}

/** How someone can sign in: with an account of these services, or with a code by email. */
export type SignInWay = "github" | "google" | "email"

/** Finds out who someone is. What they may do is up to `ProjectAccess`. */
export interface SignIn {
  /** Whether people sign in on a page of the app. The app then has to load for everyone. */
  usesApp: boolean
  /** What the page for signing in offers, in this order. */
  ways: readonly SignInWay[]
  /** Sends someone away to sign in. They come back to the page that they asked for. */
  start(request: Request): Promise<Response>
  /** Answers the addresses under `/auth/`, where people come back to. */
  finish(request: Request): Promise<Response>
  /** Returns null for someone who is signed out, and "unknown" when nobody can tell right now. */
  findSession(request: Request): Promise<Session | "unknown" | null>
}

/** The app's page for signing in. `page` in its address says where people get to afterwards. */
export const SIGN_IN_PAGE = "/sign-in"

/** Tells that page which ways there are. */
export const SIGN_IN_WAYS = "/auth/ways"

export const NOT_WORKING = "Sign-in isn’t working right now. Try again in a minute."
