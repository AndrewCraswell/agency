import type { Post, Organization } from "../domain/model"
import { matchesAccount } from "../domain/scheduling.ts"

export function inQueue(posts: Post[], status: string) {
  return posts.filter((p) => {
    if (p.status === "Approved" && p.clientReview?.length) {
      return status === "With clients"
    }

    return p.status === status
  })
}

export function reviewQueue(posts: Post[], accounts: Organization["accounts"], status: string, accountId: string) {
  const candidates = inQueue(posts, status)
  const available = accounts.filter((account) => candidates.some((post) => matchesAccount(post, account, accounts)))

  function forAccount(id: string) {
    const account = available.find((item) => item.id === id)

    return account ? posts.filter((post) => matchesAccount(post, account, accounts)) : posts
  }

  const scoped = forAccount(accountId)
  const byStatus = (value: string) => inQueue(scoped, value)

  function nextForAccount(id: string, current: Post) {
    const results = inQueue(forAccount(id), status)

    return results.some((post) => post.id === current.id) ? current : results[0]
  }

  return {
    available,
    selectedAccount: available.find((account) => account.id === accountId),
    items: byStatus(status),
    byStatus,
    nextForAccount
  }
}

export function workspaceQueue(posts: Post[], workspaceId: string) {
  return posts.filter(
    (p) =>
      p.workspaceId === workspaceId &&
      ["In review", "Approved"].includes(p.status) &&
      p.clientReview?.some((c) => p.channels.includes(c))
  )
}

export function workspaceChannels(post: Post) {
  return post.clientReview?.length ? post.channels.filter((c) => post.clientReview?.includes(c)) : post.channels
}
