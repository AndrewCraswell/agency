/** The service doesn't take someone's token any more, so they have to connect their account again. */
export class ExpiredConnectionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ExpiredConnectionError"
  }
}
