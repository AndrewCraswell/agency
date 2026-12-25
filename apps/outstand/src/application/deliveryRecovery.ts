import { z } from "zod"
import { requestReview } from "../domain/approval.ts"
import { postSchema, type Organization, type Post } from "../domain/model.ts"
import { channelPost, createPost, reviewError } from "../domain/posts.ts"
import { matchesAccount } from "../domain/scheduling.ts"
import { resourceId } from "./deliveryPolicy.ts"

export const correctionInput = z.strictObject({
  channel: postSchema.shape.title,
  attempt: resourceId.optional(),
  revision: postSchema.shape.revision,
  body: postSchema.shape.body,
  title: postSchema.shape.title.optional()
})

export type Edit = z.infer<typeof correctionInput>

export function recoveryTargets(post: Post, accounts: Organization["accounts"], sample: boolean) {
  return accounts.flatMap((account) => {
    const channel = account.platform
    const result = post.delivery?.[channel]

    if (
      result?.status !== "Failed" ||
      result.revision !== post.revision ||
      result.corrections?.[account.id] ||
      !matchesAccount(post, account, accounts)
    ) {
      return []
    }

    const job = result.rejected?.find((entry) => entry.accountId === account.id)

    // Seeded history predates the simulator. A live job always requires a confirmed rejection.
    if (!job && !(sample && post.status === "Published" && !result.rejected)) {
      return []
    }

    return [{ account, channel, job, detail: result.detail }]
  })
}

export type RecoveryTarget = ReturnType<typeof recoveryTargets>[number]

export function correctionError(post: Post, { channel, body, title }: Edit) {
  if (title !== undefined && (post.format !== "Article" || !title.trim())) {
    return "Check the article title."
  }

  if ((title ?? post.title) === post.title && body === (post.variants[channel] ?? post.body)) {
    return "Make a change before sending this version for review."
  }

  const variants = { ...post.variants }
  delete variants[channel]

  return reviewError({ ...post, channels: [channel], title: title ?? post.title, body, variants })
}

// A correction starts its own review. Editing the original would invalidate sibling approvals and schedules.
export function createCorrection(document: Organization, source: Post, target: RecoveryTarget, edit: Edit, now: Date) {
  const { account, channel, job } = target
  const result = source.delivery?.[channel]

  if (!result || correctionError(source, edit)) {
    return
  }

  const media = channelPost(source, channel)
  const variants = { ...media.variants }

  for (const name of source.channels) {
    delete variants[name]
  }

  if (source.format === "Article") {
    variants.accountId = account.id
    delete variants.link
  }

  if (!media.video) {
    delete variants.videoSrc
  }

  const post = requestReview(
    document,
    {
      ...createPost(source.format, source.workspaceId, edit.title ?? source.title, edit.body),
      asset: media.asset,
      alt: media.alt,
      gallery: media.gallery,
      video: media.video,
      instagramCrops: channel === "Instagram" ? source.instagramCrops : undefined,
      labels: source.labels,
      channels: [channel],
      accountIds: [account.id],
      variants,
      clientReview: [channel],
      reviewMembersOnly: source.reviewMembersOnly,
      scheduleAfterApproval: false
    },
    now
  )

  result.corrections = { ...result.corrections, [account.id]: post.id }
  result.rejected = result.rejected?.filter((entry) => entry.attempt !== job?.attempt)
  document.posts.unshift(post)

  return post
}
