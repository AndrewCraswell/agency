import type { Organization, Post } from "../domain/model"
import { reviewError } from "../domain/posts.ts"
import { matchesAccount } from "../domain/scheduling.ts"
import { connected } from "./deliveryPolicy.ts"
import { samePost } from "./draftRecovery.ts"

export function directPublishing(data: Organization, post: Post) {
  return (
    data.preferences[post.workspaceId + "Approval workflow"] === "Off" &&
    ["Draft", "Changes requested"].includes(post.status)
  )
}

export function canPublishNow(data: Organization, post: Post) {
  return (
    directPublishing(data, post) ||
    (post.status === "Approved" &&
      !post.clientReview?.length &&
      samePost(
        post,
        data.posts.find((p) => p.id === post.id)
      ))
  )
}

export function publicationIssue(data: Organization, post: Post, now: number) {
  if (!canPublishNow(data, post)) {
    return "Finish review or check the publishing status first."
  }

  if (data.preferences["paused-" + post.workspaceId] === "yes") {
    return "Resume publishing for this client first."
  }

  if (Object.values(post.delivery ?? {}).some((d) => d.revision === post.revision)) {
    return "Check the delivery results to retry a failed channel."
  }

  const accounts = data.accounts.filter((a) => matchesAccount(post, a, data.accounts))

  for (const channel of post.channels) {
    const selected = accounts.filter((a) => a.platform === channel)

    if (!selected.length) {
      return "Choose an account for " + channel + "."
    }

    if (selected.some((a) => !connected(a, now))) {
      return "Reconnect " + channel + " first."
    }
  }

  const ids = post.variants.accountId ? [post.variants.accountId] : post.accountIds

  if (ids?.some((id) => !accounts.some((a) => a.id === id))) {
    return "Check the selected accounts."
  }

  return reviewError(post.format === "Article" ? { ...post, status: "Scheduled" } : post)
}
