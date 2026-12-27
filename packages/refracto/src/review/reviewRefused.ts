/** Why someone's review isn't taken: their account at the repository's host, or their role in the project. */
export const REFUSAL_REASONS = ["cannotPush", "connectionExpired", "notConnected", "viewer"] as const

export type RefusalReason = (typeof REFUSAL_REASONS)[number]

/** The page says what would help, such as connecting an account. */
export class ReviewRefusedError extends Error {
  readonly reason: RefusalReason

  constructor(reason: RefusalReason, message: string) {
    super(message)
    this.name = "ReviewRefusedError"
    this.reason = reason
  }
}
