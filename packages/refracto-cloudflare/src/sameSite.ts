import { sendProblem } from "@better-apps/refracto/review/sendProblem"

/** Browsers send another site's address with its requests, and don't let it send JSON without asking first. */
export function isSameSite({ headers, url }: Request): boolean {
  return headers.get("origin") === new URL(url).origin && headers.get("content-type") === "application/json"
}

/** The reason is for the page, when it can offer more than the message. */
export function refuse(status: number, message: string, reason?: string): Response {
  return sendProblem(status, message, { reason })
}
