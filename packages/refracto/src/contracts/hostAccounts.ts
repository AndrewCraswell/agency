/** Someone's account at a service that keeps repositories. */
export interface HostAccount {
  /** What it is called there, such as `ada`. */
  name: string
  /** Lets Refracto do what this person may do there. */
  token: string
  /** When the token stops working, or null when it doesn't. */
  expiresAt: number | null
  /** Gets the next token, and works once. Null when the service gave none. */
  renewalKey: string | null
}

/** Where someone comes back to after they let Refracto use their account. */
export interface ConnectionAttempt {
  returnAddress: string
  /** Comes back unchanged, so nobody else can finish the attempt. */
  state: string
  /** Proves that whoever swaps the code is the one who asked for it. */
  codeVerifier: string
  /** Whether the service asks which account to use, also when someone is signed in there. */
  choosesAccount: boolean
}

/** Connects people's accounts at one service, such as GitHub. Everything rejects when the service isn't answering. */
export interface HostAccounts {
  /** The service's name, for messages to people. */
  name: string
  /** The service's own page, where someone lets Refracto use their account. */
  findStartPage(attempt: ConnectionAttempt): Promise<string>
  /** Swaps the code that came back. Returns null when it is too old, or someone used it before. */
  connect(code: string, attempt: Pick<ConnectionAttempt, "codeVerifier" | "returnAddress">): Promise<HostAccount | null>
  /** Returns null when the person has to connect the account again. */
  renew(account: HostAccount): Promise<HostAccount | null>
  /** Takes back what the person allowed, on all of their devices. */
  disconnect(token: string): Promise<void>
}
