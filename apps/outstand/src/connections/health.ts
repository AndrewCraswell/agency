import type { Post, Organization } from "../domain/model.ts"
import { matchesAccount } from "../domain/scheduling.ts"

type Account = Organization["accounts"][number]

export function connectionHealth(account: Account, now: Date) {
  const expiry = account.expiresAt ? Date.parse(account.expiresAt) : Infinity
  const days = expiry <= now.getTime() ? 0 : Math.max(1, Math.ceil((expiry - now.getTime()) / 86400000))
  const pending = account.state === "Pending"
  const disconnected = ["Disconnected", "Reconnect", "Expired"].includes(account.state)
  const expiring = (account.state === "Connected" || account.state === "Sample") && days <= 7
  let label = account.state

  if (expiring) {
    label = days <= 0 ? "Expired" : "Expires in " + days + (days === 1 ? " day" : " days")
  } else if (pending) {
    label = "Waiting"
  }

  return { pending, label, reconnect: disconnected || expiring, expired: disconnected || (expiring && days <= 0) }
}

function activityStatus(post: Post, platform: string) {
  const result = post.delivery?.[platform]

  return result && result.revision === post.revision ? result.status : post.status
}

export function blockedBy(post: Post, account: Account, accounts: Organization["accounts"]) {
  return activityStatus(post, account.platform) === "On hold" && matchesAccount(post, account, accounts)
}

export function accountActivity(
  posts: Post[],
  accounts: Organization["accounts"],
  disconnected: Account[],
  workspaceId: string
) {
  const counts = new Map<string, { scheduled: number; held: number }>()
  const heldPosts = new Set<string>()
  const offline = new Set(disconnected.map((entry) => entry.id))

  for (const post of posts) {
    if (
      post.workspaceId !== workspaceId ||
      (post.status !== "Scheduled" && post.status !== "On hold" && !post.delivery)
    ) {
      continue
    }

    for (const account of accounts) {
      const status = activityStatus(post, account.platform)

      if ((status !== "Scheduled" && status !== "On hold") || !matchesAccount(post, account, accounts)) {
        continue
      }

      const count = counts.get(account.id) ?? { scheduled: 0, held: 0 }

      if (status === "Scheduled") {
        count.scheduled++
      } else {
        count.held++

        if (offline.has(account.id)) {
          heldPosts.add(post.id)
        }
      }

      counts.set(account.id, count)
    }
  }

  return {
    label: (accountId: string) => {
      const count = counts.get(accountId)

      if (!count) {
        return undefined
      }

      return count.held ? count.held + " on hold" : count.scheduled + " scheduled"
    },
    held: heldPosts.size
  }
}
