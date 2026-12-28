/** Says why a run can't start, in a sentence for people. Trying again wouldn't help. */
export class NotStartedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "NotStartedError"
  }
}
