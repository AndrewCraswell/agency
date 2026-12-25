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

export function blockedBy(post: Post, account: Account, accounts: Organization["accounts"]) {
  return (
    matchesAccount(post, account, accounts) &&
    (post.status === "On hold" || post.delivery?.[account.platform]?.status === "On hold")
  )
}
