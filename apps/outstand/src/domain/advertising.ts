import { z } from "zod"
import { canManage, canSchedule, type Identity } from "./identity.ts"
import type { Organization, Post } from "./model"
import { destinationError } from "./posts.ts"
import { publishedOn } from "./scheduling.ts"

const key = z.string().min(1).max(150)
const cents = z.number().int().min(100).max(100000000)

const account = z.strictObject({
  id: key,
  name: z.string().trim().min(1).max(90),
  platform: key,
  limit: cents,
  paused: z.boolean()
})

const plan = z.strictObject({
  account: key,
  post: key,
  revision: z.number().int().positive(),
  budget: cents,
  days: z.number().int().min(1).max(30),
  audience: z.string().trim().min(1).max(150)
})

const campaign = plan.extend({
  id: key,
  title: key,
  version: key,
  requestedBy: key,
  requestedAt: z.number(),
  approvedBy: key.optional(),
  approvedAt: z.number().optional(),
  started: z.number().optional(),
  charges: z.array(z.number()).max(30).optional(),
  elapsed: z.number().default(0),
  closed: z.enum(["Cancelled", "Declined"]).optional()
})

export const advertising = z.strictObject({
  revision: z.number().int().nonnegative(),
  accounts: z.array(account).max(50),
  campaigns: z.array(campaign)
})

export const adCommand = z.discriminatedUnion("action", [
  account.omit({ id: true }).extend({ action: z.literal("account"), id: key.optional() }),
  plan.extend({ action: z.literal("request"), version: key }),
  z.strictObject({ action: z.enum(["approve", "decline", "cancel"]), id: key })
])

export type Advertising = z.infer<typeof advertising>

export type AdCommand = z.infer<typeof adCommand>

export type Campaign = z.infer<typeof campaign>

export const adChannels = ["Instagram", "Facebook", "LinkedIn", "X", "TikTok", "Pinterest", "YouTube"]

export function money(amount: number) {
  return (amount / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })
}

export function parseBudget(value: string) {
  return /^\d{1,7}(?:\.\d\d?)?$/.test(value) ? Math.round(Number(value) * 100) : 0
}

// Each active day is billed at its start. Keep its timestamp when a run stops so
// resuming after a pause never attributes old spend to a new reporting month.
export function chargeDates(c: Campaign, now: number) {
  const dates = [...(c.charges ?? [])]

  if (c.started !== undefined && now >= c.started) {
    for (let i = dates.length; i < c.days; i++) {
      const at = c.started + i * 86400000 - c.elapsed

      if (at > now) {
        break
      }

      dates.push(at)
    }
  }

  return dates
}

function stopRun(c: Campaign, now: number) {
  if (c.started === undefined) {
    return
  }

  c.charges = chargeDates(c, now)
  c.elapsed = Math.max(1, paidResults(c, now).elapsed)
  delete c.started
}

export function daySpend(c: Campaign, days: number) {
  return Math.floor((c.budget * days) / c.days)
}

export function paidResults(c: Campaign, now: number) {
  const day = 86400000
  const duration = c.days * day
  const elapsed = Math.min(duration, c.elapsed + (c.started === undefined ? 0 : Math.max(0, now - c.started)))
  const spend = daySpend(c, chargeDates(c, now).length)

  function status() {
    if (c.closed) {
      return c.closed
    }

    if (!c.approvedBy) {
      return "Needs approval"
    }

    if (elapsed >= duration) {
      return "Complete"
    }

    if (c.started !== undefined) {
      return "Running"
    }

    return elapsed ? "Paused" : "Waiting for publication"
  }

  const state = status()

  return { spend, reach: 2 * spend, clicks: Math.floor(spend / 50), state, elapsed }
}

export function available(book: Advertising, id: string, now: number) {
  const cap = book.accounts.find((a) => a.id === id)?.limit ?? 0

  return book.campaigns
    .filter((c) => c.account === id)
    .reduce((left, c) => left - (c.closed ? paidResults(c, now).spend : c.budget), cap)
}

export function activate(book: Advertising, post: Post, platform: string, version: string, now: number) {
  if (!publishedOn(post, platform)) {
    return false
  }

  let changed = false

  for (const c of book.campaigns) {
    if (
      c.post !== post.id ||
      c.closed ||
      !c.approvedBy ||
      c.started !== undefined ||
      c.version !== version ||
      post.revision !== c.revision
    ) {
      continue
    }

    const match = book.accounts.find((a) => a.id === c.account && a.platform === platform)

    if (!match || match.paused || paidResults(c, now).state === "Complete") {
      continue
    }

    c.started = now
    changed = true
  }

  return changed
}

type Scope = {
  data: Organization
  workspaceId: string
  actor?: Identity
  name: string
  now: number
  version: (post: Post, platform: string) => Promise<string>
}

export async function changeAdvertising(original: Advertising, input: AdCommand, scope: Scope) {
  const { actor, workspaceId, data, name, now, version } = scope
  const admin = canManage(actor)

  if (
    !canSchedule(actor) ||
    !data.workspaces.some((w) => w.id === workspaceId) ||
    (actor?.role === "Member" && actor.workspaceId !== workspaceId)
  ) {
    return { error: "Choose a client you can manage." }
  }

  const book = structuredClone(original)
  book.revision++
  const find = (id: string) => data.posts.find((p) => p.id === id && p.workspaceId === workspaceId)

  if (input.action === "account") {
    if (!admin || !adChannels.includes(input.platform)) {
      return { error: "Ask an admin to manage ad accounts." }
    }

    const saved = book.accounts.find((a) => a.id === input.id)

    if (
      (input.id && !saved) ||
      (saved && saved.platform !== input.platform) ||
      (!saved && book.accounts.length >= 50)
    ) {
      return { error: "Check the ad account." }
    }

    if (book.accounts.some((a) => a.id !== input.id && a.name.toLowerCase() === input.name.toLowerCase())) {
      return { error: "Choose a different account name." }
    }

    const next = {
      id: saved?.id ?? crypto.randomUUID(),
      name: input.name,
      limit: input.limit,
      platform: input.platform,
      paused: input.paused
    }

    if (saved) {
      Object.assign(saved, next)
    } else {
      book.accounts.push(next)
    }

    if (available(book, next.id, now) < 0) {
      return { error: "The limit must cover spent and reserved budgets." }
    }

    for (const c of book.campaigns.filter((c) => c.account === next.id && !c.closed)) {
      if (next.paused && c.started !== undefined) {
        stopRun(c, now)
      }

      if (!next.paused) {
        const post = find(c.post)

        if (post) {
          activate(book, post, next.platform, await version(post, next.platform), now)
        }
      }
    }

    return book
  }

  const previous = input.action === "request" ? undefined : book.campaigns.find((c) => c.id === input.id)

  if (input.action !== "request" && (!previous || previous.closed || paidResults(previous, now).state === "Complete")) {
    return { error: "This boost is already closed." }
  }

  if (previous && (input.action === "cancel" || input.action === "decline")) {
    if (
      (!admin && (input.action === "decline" || previous.requestedBy !== name || previous.approvedBy)) ||
      (previous.approvedBy && input.action === "decline")
    ) {
      return { error: "Ask an admin to change this boost." }
    }

    previous.closed = input.action === "cancel" ? "Cancelled" : "Declined"
    stopRun(previous, now)

    return book
  }

  const item = input.action === "request" ? input : previous
  const target = book.accounts.find((a) => a.id === item?.account)

  if (!target || !item || target.paused) {
    return { error: "Choose an active ad account." }
  }

  const post = find(item.post)

  if (
    !post ||
    post.format === "Article" ||
    !post.channels.includes(target.platform) ||
    post.revision !== item.revision ||
    destinationError(post, target.platform) ||
    item.version !== (await version(post, target.platform))
  ) {
    return { error: "The post changed. Save it and request a new boost." }
  }

  if (input.action === "request") {
    if (available(book, target.id, now) < input.budget) {
      return { error: "The budget exceeds the remaining account limit." }
    }

    if (
      book.campaigns.some(
        (c) => c.account === target.id && c.post === post.id && !c.closed && paidResults(c, now).state !== "Complete"
      )
    ) {
      return { error: "This account already has a boost for this post." }
    }

    const automatic = data.preferences[workspaceId + "Require approval for boosts"] === "no"
    book.campaigns.unshift({
      ...plan.parse({
        account: input.account,
        post: input.post,
        revision: input.revision,
        budget: input.budget,
        days: input.days,
        audience: input.audience
      }),
      id: crypto.randomUUID(),
      title: post.title,
      version: input.version,
      requestedBy: name,
      requestedAt: now,
      elapsed: 0,
      approvedBy: automatic ? name : undefined,
      approvedAt: automatic ? now : undefined
    })
  } else if (previous && admin && !previous.approvedBy) {
    previous.approvedBy = name
    previous.approvedAt = now
  } else {
    return { error: "Only an admin can approve a pending boost." }
  }

  activate(book, post, target.platform, item.version, now)

  return book
}
