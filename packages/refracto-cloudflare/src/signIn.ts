import type { CONNECTIONS_HEADER } from "@better-apps/refracto/review/terminalSignIn"

/** Someone's account at a service that keeps repositories, such as GitHub. */
export interface ConnectedAccount {
  /** What it is called there. */
  name: string
  /**
   * Their own key to their repositories. It says what they may do there, and their approvals are committed with it. Returns
   * null when they have to connect the account again, and rejects when the service isn't answering.
   */
  findToken(this: void): Promise<string | null>
}

/** Someone who signed in. */
export interface Reviewer {
  /** Stays the same when their name or their address changes. */
  id: string
  name: string
  /** Theirs for sure. Nobody can sign in with an address that they haven't confirmed. */
  email: string
  /** By the service's address, such as `github.com`. Someone who signed in with a code by email may have none. */
  accounts: ReadonlyMap<string, ConnectedAccount>
}

/** The name and the value of a header. */
export type SessionHeader = readonly [name: "set-cookie" | typeof CONNECTIONS_HEADER, value: string]

export interface Session {
  reviewer: Reviewer
  /**
   * A fingerprint of its token, when it came with one and not with cookies. Another website can't make someone's browser send
   * that.
   */
  terminalId?: string
  /**
   * What has to go back with the answer, because the old ones have run out: cookies for a browser, and connections for a
   * terminal. Ask for them last.
   */
  readHeaders(this: void): readonly SessionHeader[]
}

/** How someone can sign in: with an account of these services, or with a code by email. */
export type SignInWay = "github" | "google" | "email"

/** Finds out who someone is. What they may do is up to `ProjectAccess`. */
export interface SignIn {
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

export const SIGNED_OUT = "You’re signed out. Reload the page to sign in."

export const NOT_WORKING = "Sign-in isn’t working right now. Try again in a minute."
