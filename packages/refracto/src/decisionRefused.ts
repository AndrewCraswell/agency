/** Refuses a decision that this run or its branch can't have, and says why. Trying again wouldn't help. */
export class DecisionRefusedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "DecisionRefusedError"
  }
}
