import { requestReview, remainingChannels, retainedVotes } from "../domain/approval.ts"
import type { Post, Organization } from "../domain/model"
import { draftError, reviewError, updatePost } from "../domain/posts.ts"

export function validatePost(post: Post, contributor: boolean) {
  if (contributor && !["Draft", "In review", "Changes requested"].includes(post.status)) {
    return "Send this post for review before scheduling."
  }

  return post.status === "Draft" ? draftError(post) : reviewError(post)
}

export function savePost(w: Organization, p: Post, contributor: boolean) {
  const previous = w.posts.find((item) => item.id === p.id)
  const result = updatePost(w, p)

  if (p.status === "In review") {
    const next = requestReview(w, result, new Date(), contributor)

    if (previous) {
      next.approvals = [...(previous.approvals ?? []), ...retainedVotes(w, previous, next)]
      next.clientReview = remainingChannels(next)
    }

    Object.assign(result, next)
  }

  return result
}
