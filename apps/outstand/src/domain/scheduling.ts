import { workspaceZone, scheduleInstant } from "./clock.ts"
import { canSchedule, type Identity } from "./identity.ts"
import type { Post, Organization } from "./model"
import { localDate, plusDays } from "./posts.ts"

type Accounts = Organization["accounts"]

// A confirmed channel can receive engagement while the other destinations are still pending.
export function publishedOn(post: Post, channel: string) {
  if (!post.channels.includes(channel)) {
    return false
  }

  const result = post.delivery?.[channel]

  if (!result) {
    return post.status === "Published"
  }

  return (
    result.revision === post.revision &&
    result.status === "Published" &&
    ["Approved", "Scheduled", "Published"].includes(post.status)
  )
}

export function canReschedule(post: Post, session?: Identity) {
  return (
    canSchedule(session) &&
    post.status !== "Published" &&
    !Object.values(post.delivery ?? {}).some((result) => result.status === "Published")
  )
}

function destinations(post: Post) {
  return post.variants.accountId ? [post.variants.accountId] : (post.accountIds ?? [])
}

export function matchesAccount(post: Post, account: Accounts[number], accounts: Accounts) {
  if (post.workspaceId !== account.workspaceId || !post.channels.includes(account.platform)) {
    return false
  }

  const targets = destinations(post)

  if (targets.length) {
    return targets.includes(account.id)
  }

  // A platform alone identifies a destination only when this client has one such account.
  return !accounts.some(
    (a) => a.id !== account.id && a.workspaceId === account.workspaceId && a.platform === account.platform
  )
}

function channelTargets(post: Post, channel: string, accounts: Accounts) {
  const ids = destinations(post)

  if (post.channels.length === 1) {
    return ids
  }

  return accounts
    .filter((a) => a.workspaceId === post.workspaceId && a.platform === channel && ids.includes(a.id))
    .map((a) => a.id)
}

export function overlappingChannel(a: Post, b: Post, accounts: Accounts) {
  if (a.workspaceId !== b.workspaceId || a.id === b.id) {
    return
  }

  return a.channels.find((channel) => {
    if (!b.channels.includes(channel)) {
      return false
    }

    const first = channelTargets(a, channel, accounts)
    const second = channelTargets(b, channel, accounts)

    return !first.length || !second.length || first.some((id) => second.includes(id))
  })
}

export function defaultTime(post: Post, now: Date, index: number) {
  return post.date && Date.parse(post.date) > now.getTime()
    ? post.date.slice(0, 16)
    : localDate(plusDays(now, index + 1)) + "T" + (post.date.slice(11, 16) || "09:00")
}

export function timeIssue(
  post: Post,
  date: string,
  plan: Post[],
  accounts: Accounts,
  now: Date,
  preferences: Record<string, string> = {}
) {
  const value = scheduleInstant(date, workspaceZone(preferences, post.workspaceId))

  if (value === undefined || !Number.isFinite(value)) {
    return "Choose a valid date and time."
  }

  if (value <= now.getTime()) {
    return "Choose a future time."
  }

  for (const other of plan) {
    if (!other.date.startsWith(date)) {
      continue
    }

    const channel = overlappingChannel(post, other, accounts)

    if (channel) {
      return "“" + other.title + "” already uses this time on " + channel + "."
    }
  }

  return ""
}

export function reschedule(w: Organization, changes: Map<string, string>, now: Date, session?: Identity) {
  const plan = w.posts.map((p) => (changes.has(p.id) ? { ...p, date: changes.get(p.id) ?? "" } : p))
  const moving = plan.filter((p) => changes.has(p.id))

  if (
    !moving.length ||
    moving.length !== changes.size ||
    moving.some((p) => !canReschedule(p, session) || timeIssue(p, p.date, plan, w.accounts, now, w.preferences))
  ) {
    return false
  }

  w.posts = plan

  return true
}
