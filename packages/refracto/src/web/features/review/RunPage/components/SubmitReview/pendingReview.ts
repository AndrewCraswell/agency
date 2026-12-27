import { z } from "zod"
import type { ReviewSubmission } from "../../../../../../review/model.ts"
import { submissionSchema } from "../../../../../../review/schemas.ts"

/** Connecting an account leaves the page. This tab keeps the review until then, and sends it when it comes back. */
const KEY = "refracto-pending-review"
const KEPT_MS = 10 * 60 * 1000

const pendingSchema = z.object({
  project: z.string(),
  runId: z.string(),
  personId: z.string(),
  keptAt: z.number(),
  submission: submissionSchema
})

export interface ReviewOwner {
  /** The project's address. Runs of two projects can have the same ID. */
  project: string
  runId: string
  personId: string
}

export function keepReview(owner: ReviewOwner, submission: ReviewSubmission, now = Date.now()): void {
  sessionStorage.setItem(KEY, JSON.stringify({ ...owner, submission, keptAt: now }))
}

/** Returns the review only once, and only to the same person for the same run. So a link alone never approves anything. */
export function takeReview({ project, runId, personId }: ReviewOwner, now = Date.now()): ReviewSubmission | null {
  const { data: pending } = pendingSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? "null"))
  sessionStorage.removeItem(KEY)

  const isTheirs = pending?.project === project && pending.runId === runId && pending.personId === personId

  return isTheirs && now - pending.keptAt < KEPT_MS ? pending.submission : null
}
