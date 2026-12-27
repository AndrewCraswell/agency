/** Refuses a decision on a run that a newer one replaced. It would bring outdated pictures to the branch. */
export class ReplacedRunError extends Error {
  constructor(newestTitle: string) {
    super(`A newer run replaced this one: “${newestTitle}”. Finish your review there.`)
    this.name = "ReplacedRunError"
  }
}
