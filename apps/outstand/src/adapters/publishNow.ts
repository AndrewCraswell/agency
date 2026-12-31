import { destinations, hash } from "../application/deliveryPolicy"
import type { Account } from "../application/organizationSession"
import type { Organization, Post } from "../domain/model"
import { organizationHeaders, postJson, readJson } from "./httpClient"

export async function publishNow(account: Account, post: Post, accounts: Organization["accounts"]) {
  if (!import.meta.env.DEV || post.status !== "Approved" || post.clientReview?.length) {
    throw new Error("Check the approval status first.")
  }

  const targets = await destinations(post, accounts)

  const key = await hash(
    JSON.stringify([
      post.id,
      post.revision,
      post.reviewRound,
      targets.toSorted((a, b) => a.destinationId.localeCompare(b.destinationId))
    ])
  )

  const path = "/api/organizations/" + (account.session?.organizationId ?? "sample") + "/publications"
  await readJson(
    await postJson(path, { postId: post.id, targets }, { ...organizationHeaders(account), "Idempotency-Key": key })
  )

  // The worker claims due attempts and the next outbox pass projects their results.
  for (let i = 0; i < 2; i++) {
    await readJson(await postJson("/api/local/delivery-runs", {}, { "X-Outstand-Local": "simulate" }))
  }
}
