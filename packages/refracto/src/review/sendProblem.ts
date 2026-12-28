/** What each status means here, for a program that must not read sentences. */
const CODES = new Map([
  [400, "invalidRequest"],
  [401, "signedOut"],
  [403, "notAllowed"],
  [404, "notFound"],
  [409, "conflict"],
  [410, "expired"],
  [415, "invalidRequest"],
  [422, "decisionRefused"],
  [429, "tooManyTries"],
  [501, "notBuilt"],
  [503, "notAnswering"]
])

interface ProblemDetails {
  /** Names the problem when the status alone doesn't. */
  code?: string
  /** Why someone can't do this, for a page that can offer more than the message. */
  reason?: string | undefined
  /** What isn't built yet. */
  feature?: string
}

/** Says what went wrong, to people and to programs. The code stays the same when the message changes. */
export function sendProblem(status: number, message: string, details: ProblemDetails = {}): Response {
  return Response.json({ message, code: details.reason ?? CODES.get(status) ?? "failed", ...details }, { status })
}
