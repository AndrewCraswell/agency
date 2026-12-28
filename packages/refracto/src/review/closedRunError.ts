/** Refuses a decision on a run whose pull request is closed. It would change a branch that nobody works on anymore. */
export class ClosedRunError extends Error {
  constructor() {
    super("The pull request of this run was merged or closed, so nobody has to review it anymore.")
    this.name = "ClosedRunError"
  }
}
