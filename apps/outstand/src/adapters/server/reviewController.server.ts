import { DecideReview, type GuestAccess } from "../../application/decideReview.ts"
import type { Snapshot, ReviewStore } from "../../application/ports"
import { decision } from "../../application/reviewInput.ts"
import type { Identity } from "../../domain/identity"
import { activityTargets } from "../activityTargets.ts"
import { forbidden, problem, reply, failed } from "./http.server.ts"

export async function review(
  request: Request,
  repository: ReviewStore,
  state: Snapshot,
  identity: Identity,
  name: string,
  email: string,
  guest?: GuestAccess
) {
  if (identity.access !== "Reviewer" || request.method !== "POST") {
    return forbidden()
  }

  const parsed = decision.safeParse(await request.json().catch(() => null))

  if (!parsed.success) {
    return problem("Check your review.")
  }

  const handler = new DecideReview(repository, () => new Date(), activityTargets)
  const result = await handler.execute(state, parsed.data, { identity, name, email, guest })

  return "failure" in result ? failed(result) : reply(result)
}
