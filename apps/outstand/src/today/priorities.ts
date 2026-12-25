import { blockedBy, connectionHealth } from "../connections/health.ts"
import { age } from "../domain/activity.ts"
import { nextReminder } from "../domain/approval.ts"
import { monthDay } from "../domain/dates.ts"
import { type Identity } from "../domain/identity.ts"
import { sites, type Organization, type Post } from "../domain/model.ts"
import { localDate, plusDays } from "../domain/posts.ts"
import { matchesAccount } from "../domain/scheduling.ts"
import { canOpen } from "../organization/access.ts"
import { editorFor } from "../shell/postNavigation.ts"

type Priority = {
  id: string
  workspaceId: string
  kind: "Failed" | "Accounts" | "Approvals" | "Inbox" | "Missed"
  title: string
  time: string
  shortTime?: string
  action: string
  destination: string
  rank: number
  at?: number
  overdue?: boolean
  post?: Post
  account?: string
  thread?: string
}

function timeOfDay(date: Date) {
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: date.getMinutes() ? "2-digit" : undefined })
}

function reviewTime(post: Post, data: Organization, now: Date) {
  const due = Date.parse(post.reviewBy ?? "")
  const reminder = nextReminder(post, data)

  if (due <= now.getTime()) {
    return {
      time: "Overdue since " + monthDay(new Date(due)) + ", " + timeOfDay(new Date(due)),
      shortTime: "Overdue",
      at: due,
      rank: 1,
      overdue: true
    }
  }

  if (reminder !== undefined && reminder <= now.getTime()) {
    return { time: "Reminder due", at: reminder, rank: 1, overdue: true }
  }

  if (!Number.isFinite(due)) {
    return { time: "No deadline", rank: 5 }
  }

  const day = new Date(due)
  const today = localDate(now) === localDate(day)
  const tomorrow = localDate(plusDays(now, 1)) === localDate(day)
  const upcoming = tomorrow ? "tomorrow" : monthDay(day)
  const when = today ? "today" : upcoming

  return {
    time: "Due " + when + " at " + timeOfDay(day),
    shortTime: today ? "Due by " + timeOfDay(day) : "Due " + upcoming,
    at: due,
    rank: today ? 2 : 4
  }
}

function postIssues(post: Post, data: Organization, now: Date, session?: Identity) {
  const items: Priority[] = []
  const base = { id: post.id, workspaceId: post.workspaceId, post }

  for (const channel of post.channels) {
    const delivery = post.delivery?.[channel]

    if (delivery?.status === "Failed") {
      items.push({
        ...base,
        id: post.id + "/" + channel,
        kind: "Failed",
        title: post.title + " failed on " + channel,
        time: delivery.detail || "Not published",
        action: "Fix post",
        destination: "06.04",
        rank: 0
      })
    }
  }

  if (items.length) {
    return items
  }

  const clientReview = post.status === "Approved" && !!post.clientReview?.length

  if (post.status === "In review" || clientReview || post.status === "Changes requested") {
    const changes = post.status === "Changes requested"

    const title = changes
      ? "Changes requested to " + post.title
      : post.title + (clientReview ? " needs client approval" : " is ready for review")

    const edit = changes && !canOpen("07.02", session)
    const view = clientReview ? "View request" : "Review"
    const amend = edit ? "Edit post" : "See changes"
    items.push({
      ...base,
      kind: "Approvals",
      title,
      action: changes ? amend : view,
      destination: edit ? editorFor(post) : "07.02",
      ...reviewTime(post, data, now)
    })
  } else if (post.status === "Scheduled" && Date.parse(post.date) < now.getTime()) {
    const date = new Date(post.date)
    items.push({
      ...base,
      kind: "Missed",
      title: post.title + " missed its time",
      time: monthDay(date) + ", " + timeOfDay(date),
      overdue: true,
      at: date.getTime(),
      action: "Choose new time",
      destination: "02.12",
      rank: 1
    })
  }

  return items
}

function accountIssues(accounts: Organization["accounts"], posts: Post[], now: Date) {
  const items: Priority[] = []
  const blocked = new Set<string>()

  for (const account of accounts) {
    const health = connectionHealth(account, now)

    if (!health.reconnect) {
      continue
    }

    const destination = sites.includes(account.platform) ? "05.01" : "11.01"

    if (!health.expired) {
      const scheduled = posts.filter((p) => p.status === "Scheduled" && matchesAccount(p, account, accounts))

      items.push({
        id: "account/" + account.workspaceId + "/" + account.id,
        account: account.id,
        workspaceId: account.workspaceId,
        kind: "Accounts",
        title: account.platform + " access " + health.label.toLowerCase(),
        time: scheduled.length + (scheduled.length === 1 ? " scheduled post" : " scheduled posts"),
        action: "Reconnect",
        destination,
        rank: 2
      })
      continue
    }

    const held = posts.filter((p) => blockedBy(p, account, accounts))

    for (const post of held) {
      blocked.add(post.id)
    }

    const count = held.length
    const time = count ? count + (count === 1 ? " post on hold" : " posts on hold") : "Sign-in required"
    items.push({
      id: "account/" + account.workspaceId + "/" + account.id,
      account: account.id,
      workspaceId: account.workspaceId,
      kind: "Accounts",
      title: account.platform + " disconnected",
      time,
      action: "Reconnect",
      destination,
      rank: 0
    })
  }

  const byWorkspace = new Map<string, Post[]>()

  for (const p of posts) {
    if (p.status !== "On hold" || blocked.has(p.id)) {
      continue
    }

    const list = byWorkspace.get(p.workspaceId) ?? []
    list.push(p)
    byWorkspace.set(p.workspaceId, list)
  }

  for (const [workspaceId, pending] of byWorkspace) {
    const first = pending[0]
    const title = pending.length === 1 ? first.title + " is on hold" : pending.length + " posts on hold"
    items.push({
      id: "hold/" + workspaceId,
      workspaceId,
      kind: "Accounts",
      title,
      time: "Publishing paused",
      action: "Review times",
      destination: "06.11",
      rank: 3
    })
  }

  return items
}

export function priorities(data: Organization, now: Date, session?: Identity, selected = data.selected) {
  const active = session?.role === "Member" ? session.workspaceId : selected
  const visible = (row: { workspaceId: string }) => !active || row.workspaceId === active
  const posts = data.posts.filter(visible)
  const items = posts.flatMap((p) => postIssues(p, data, now, session))
  items.push(...accountIssues(data.accounts.filter(visible), posts, now))

  for (const chat of data.conversations.filter(visible)) {
    const last = chat.followUps?.at(-1)

    if (chat.state !== "Open" || last?.direction === "outbound") {
      continue
    }

    const receivedAt = last?.receivedAt ?? chat.receivedAt
    const at = receivedAt ? Date.parse(receivedAt) : undefined
    const negative = chat.sentiment === "Negative"
    const title = chat.name + " / " + (chat.subject || last?.body || chat.body)
    items.push({
      id: "chat/" + chat.id,
      thread: chat.id,
      workspaceId: chat.workspaceId,
      kind: "Inbox",
      title,
      time: age({ at: receivedAt, time: "Awaiting reply" }, now),
      action: "Open inbox",
      destination: "08.01",
      rank: negative ? 2 : 6,
      at
    })
  }

  return items
    .filter((item) => canOpen(item.destination, session))
    .sort((a, b) => a.rank - b.rank || (a.at ?? Infinity) - (b.at ?? Infinity))
}

export type AttentionItem = Priority

export function focusItems(items: Priority[]) {
  // Show one priority from each tab. Fix a broken connection before retrying a post.
  const blocked = items.find((item) => item.account && item.rank === 0)
  const publishing = blocked ?? items.find((item) => ["Failed", "Missed", "Accounts"].includes(item.kind))
  const approvals = items.find((item) => item.kind === "Approvals")
  const feedback = items.find((item) => item.kind === "Inbox")
  const summary = [publishing, approvals, feedback].filter((item) => item !== undefined)

  return [...new Set([...summary, ...items])].slice(0, 3)
}
