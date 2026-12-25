import { z } from "zod"
import { channels, postSchema, type Post } from "../domain/model.ts"
import { createPost, draftError } from "../domain/posts.ts"

const workingPost = postSchema.extend({ title: z.string().max(150) })

export const draftEntry = z
  .object({
    post: workingPost,
    base: postSchema.optional(),
    submitted: postSchema.optional()
  })
  .refine(({ post, base, submitted }) => (!base || base.id === post.id) && (!submitted || submitted.id === post.id))

export type DraftEntry = z.infer<typeof draftEntry>

export function samePost(left?: Post, right?: Post) {
  if (left === right) {
    return true
  }

  if (!left || !right) {
    return false
  }

  const a = workingPost.safeParse(left)
  const b = workingPost.safeParse(right)

  return a.success && b.success && JSON.stringify(a.data) === JSON.stringify(b.data)
}

export function canAutosave({ post, base }: DraftEntry) {
  return (
    post.status === "Draft" &&
    (!base || base.status === "Draft") &&
    !post.delivery &&
    !base?.delivery &&
    !post.reviewRound &&
    !post.requestedAt &&
    !post.scheduleAfterApproval &&
    !draftError(post) &&
    postSchema.safeParse(post).success
  )
}

// An acknowledged write can arrive after more typing, or while the tab is reloading.
export function afterSave(entry: DraftEntry, saved: Post): DraftEntry | undefined {
  const post = { ...entry.post, revision: saved.revision, history: saved.history }

  return samePost(post, saved) ? undefined : { post, base: saved }
}

export function draftConflict(entry: DraftEntry, original?: Post) {
  return !samePost(entry.base, original) && !(entry.submitted && samePost(entry.submitted, original))
}

export function recoverDraft(entry: DraftEntry, current?: Post) {
  if (samePost(entry.post, current)) {
    return undefined
  }

  if (current && samePost(entry.submitted, current)) {
    return afterSave(entry, current)
  }

  return entry
}

// History records shared wording only. A newer override would mask the restored copy.
export function restoreWording(source: Post, body: string) {
  const variants = { ...source.variants }

  for (const channel of channels) {
    delete variants[channel]
  }

  delete variants.auto

  return independentDraft({ ...source, body, variants })
}

export function independentDraft(post: Post): Post {
  const {
    format,
    workspaceId,
    title,
    body,
    channels,
    accountIds,
    labels,
    variants,
    asset,
    alt,
    video,
    gallery,
    channelMedia,
    instagramCrops
  } = post

  return {
    ...createPost(format, workspaceId, title, body),
    channels,
    accountIds,
    labels,
    variants,
    asset,
    alt,
    video,
    gallery,
    channelMedia,
    instagramCrops
  }
}
