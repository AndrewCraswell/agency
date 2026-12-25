import { z } from "zod"
import { channelVersion } from "../domain/approval.ts"
import type { Post, Organization } from "../domain/model"
import { matchesAccount } from "../domain/scheduling.ts"

export async function hash(value: string) {
  const result = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))

  return Array.from(new Uint8Array(result), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export const resourceId = z
  .string()
  .max(120)
  .regex(/^[a-zA-Z0-9_-]+$/)

const target = z.strictObject({ destinationId: resourceId, contentVersion: resourceId })

const targets = z
  .array(target)
  .min(1)
  .max(100)
  .refine((list) => new Set(list.map((t) => t.destinationId)).size === list.length)

const slot = z.strictObject({
  postId: resourceId,
  target,
  localTime: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/),
  zone: z.string().min(1).max(200),
  offset: z
    .string()
    .regex(/^[+-](?:[01]\d|2[0-3]):[0-5]\d$/)
    .optional()
})

export const batchInput = z.strictObject({ slots: z.array(slot).min(1).max(100) })

export const publicationInput = z.strictObject({
  postId: resourceId,
  targets,
  reservationBatchId: resourceId.optional()
})

export const decisionInput = z
  .strictObject({
    expectedReviewRevision: z.number().int().positive(),
    decision: z.enum(["approve", "request_changes"]),
    targets,
    comment: z.string().trim().min(1).max(200).optional()
  })
  .refine((input) => input.decision === "approve" || !!input.comment)

export type Target = z.infer<typeof target>

export type Slot = z.infer<typeof slot>

export type Account = Organization["accounts"][number]

export async function versionFor(post: Post, account: Account) {
  return { destinationId: account.id, contentVersion: await hash(channelVersion(post, account.platform)) }
}

export async function destinations(post: Post, accounts: Account[], visible = post.channels) {
  return Promise.all(
    accounts.flatMap((a) =>
      visible.includes(a.platform) && matchesAccount(post, a, accounts) ? [versionFor(post, a)] : []
    )
  )
}

export function connected(account: Account, now: number) {
  return ["Sample", "Connected"].includes(account.state) && (!account.expiresAt || Date.parse(account.expiresAt) > now)
}

export function eligibleToSend(post: Post, account: Account, now: number) {
  return (
    ["Approved", "Scheduled"].includes(post.status) &&
    !post.clientReview?.length &&
    !post.delivery?.[account.platform]?.corrections?.[account.id] &&
    !["On hold", "Changes requested", "Published"].includes(post.delivery?.[account.platform]?.status ?? "") &&
    connected(account, now)
  )
}

export { resolveInstant } from "../domain/clock.ts"
