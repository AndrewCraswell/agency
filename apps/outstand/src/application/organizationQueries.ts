import { weeklyProgress } from "../domain/goals.ts"
import { type Identity } from "../domain/identity.ts"
import type { Organization, Post } from "../domain/model"
import { localDate, plusDays } from "../domain/posts.ts"
import { matchesAccount } from "../domain/scheduling.ts"
import { destinations } from "./deliveryPolicy.ts"
import { inQueue } from "./reviewQueue.ts"

export const queues = ["pending", "with_clients", "changes_requested", "approved"] as const

const reviewStates = {
  pending: "In review",
  with_clients: "With clients",
  changes_requested: "Changes requested",
  approved: "Approved"
} as const

type Queue = keyof typeof reviewStates

export function weekSummary(organization: Organization, start: string, workspaceId?: string) {
  const first = new Date(start + "T12:00:00")
  const until = localDate(plusDays(first, 7))
  const workspaces = organization.workspaces.filter((c) => !workspaceId || c.id === workspaceId)
  const { goals } = weeklyProgress(workspaces, organization.posts, first)
  const holds = new Map<string, number>()

  for (const post of organization.posts) {
    if (post.status === "On hold" && post.date >= start && post.date < until) {
      holds.set(post.workspaceId, (holds.get(post.workspaceId) ?? 0) + 1)
    }
  }

  const zones = new Set(
    workspaces.map((c) => organization.preferences[c.id + "Scheduling time zone"] || "America/Los_Angeles")
  )

  return {
    start,
    until,
    zone: zones.size > 1 ? "workspace-local" : ([...zones][0] ?? "UTC"),
    workspaces: goals.map(({ workspace, goals: [weekly] }) => ({
      workspaceId: workspace.id,
      planned: weekly.actual,
      target: weekly.count,
      held: holds.get(workspace.id) ?? 0
    }))
  }
}

export async function postDetails(post: Post, accounts: Organization["accounts"], source = post) {
  const delivery = ["Scheduled", "Published", "On hold"].includes(post.status)

  return {
    id: post.id,
    workspaceId: post.workspaceId,
    title: post.title,
    body: post.body,
    format: post.format.toLowerCase(),
    assetIds: post.asset ? [post.asset, ...(post.gallery ?? [])] : [],
    revision: post.revision,
    targets: await destinations(source, accounts, post.channels),
    reviewState: delivery ? "closed" : post.status,
    deliveryState: delivery ? post.status : "unpublished"
  }
}

export function plannedPosts(organization: Organization, range: { from: string; until: string; workspaceId?: string }) {
  return organization.posts
    .filter(
      (p) => (!range.workspaceId || p.workspaceId === range.workspaceId) && p.date >= range.from && p.date < range.until
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

export async function reviewSummary(
  organization: Organization,
  source: Organization,
  actor?: Identity,
  accountId?: string,
  queue?: Queue
) {
  const accounts = organization.accounts

  const original = (p: Post) => source.posts.find((row) => row.id === p.id) ?? p

  const posts = accountId
    ? organization.posts.filter((p) =>
        accounts.some(
          (a) => a.id === accountId && p.channels.includes(a.platform) && matchesAccount(original(p), a, accounts)
        )
      )
    : organization.posts

  const counts = { pending: 0, with_clients: 0, changes_requested: 0, approved: 0 }
  const rows = []

  for (const key of queues) {
    const group = inQueue(posts, reviewStates[key])
    counts[key] = group.length

    if (queue && key !== queue) {
      continue
    }

    for (const p of group) {
      const canDecide = (!actor || actor.access === "Reviewer") && key === "with_clients"
      rows.push({
        id: original(p).reviewRound || p.id,
        postId: p.id,
        revision: reviewRevision(original(p)),
        queue: key,
        targets: await destinations(original(p), accounts, canDecide ? p.clientReview : p.channels),
        availableActions: canDecide ? ["approve", "request_changes"] : []
      })
    }
  }

  return { counts, rows }
}

export function reviewRevision(p: Post) {
  return p.revision + (p.approvals?.length ?? 0) + (p.comments?.filter((c) => !c.private).length ?? 0)
}
