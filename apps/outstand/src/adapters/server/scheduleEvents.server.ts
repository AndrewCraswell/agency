import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { record } from "../../application/recordActivity.ts"
import { commitFor } from "../../application/resourceChanges.ts"
import { deliveries, posts, organizations, resourceVersions } from "../../db/schema.ts"
import { enabled } from "../../domain/activity.ts"
import { channelVersion } from "../../domain/approval.ts"
import { scheduleInstant, workspaceZone } from "../../domain/clock.ts"
import { type Post } from "../../domain/model.ts"
import { activityTargets } from "../activityTargets.ts"
import { publishedCampaigns } from "./advertising.server.ts"
import { materialize } from "./enqueue.server.ts"
import { capture, organizationRecipient } from "./mailbox.server.ts"
import { organizationRepository } from "./organizationRepository.server.ts"
import { prepared } from "./prepared.server.ts"
import { resourceStatements } from "./transactions.server.ts"
import { guard } from "./transactions.server.ts"

export const waiting = z.object({
  post: z.string(),
  workspaceId: z.string(),
  publisher: z.string(),
  zone: z.string(),
  due: z.number(),
  revision: z.number()
})

export const delivered = z.object({ workspaceId: z.string(), post: z.string(), delivery: z.string() })

function updatePost(db: D1Database, organizationId: string, original: string, post: Post) {
  const orm = drizzle(db)

  return [
    prepared(
      db,
      orm
        .update(posts)
        .set({ data: JSON.stringify(post) })
        .where(and(eq(posts.organizationId, organizationId), eq(posts.id, post.id), eq(posts.data, original)))
    ),
    guard(db, sql`changes()=1`),
    prepared(
      db,
      orm
        .update(organizations)
        .set({ revision: sql`revision+1` })
        .where(eq(organizations.id, organizationId))
    ),
    prepared(
      db,
      orm
        .insert(resourceVersions)
        .values({
          organizationId,
          kind: "posts",
          id: post.id,
          modified: sql`(select revision from ${organizations} where id=${organizationId})`
        })
        .onConflictDoUpdate({
          target: [resourceVersions.organizationId, resourceVersions.kind, resourceVersions.id],
          set: { modified: sql`excluded.modified` }
        })
    )
  ]
}

export async function resumeSchedule(
  db: D1Database,
  organizationId: string,
  event: z.infer<typeof waiting>,
  now: number
) {
  const state = await organizationRepository(db, organizationId).open("", false)
  const post = state.document.posts.find((p) => p.id === event.post && p.workspaceId === event.workspaceId)

  if (
    !post ||
    post.status !== "Scheduled" ||
    post.revision !== event.revision ||
    scheduleInstant(post.date, event.zone) !== event.due ||
    workspaceZone(state.document.preferences, post.workspaceId) !== event.zone
  ) {
    return []
  }

  if (event.due <= now) {
    return updatePost(db, organizationId, JSON.stringify(post), { ...post, status: "On hold" })
  }

  const sample = /^(demo|preview):/.test(organizationId)

  const writes = await materialize(
    db,
    organizationId,
    post,
    event.zone,
    event.publisher,
    event.due,
    now,
    sample ? state.document.accounts : undefined
  )

  if (!writes) {
    return "waiting" as const
  }

  return [
    guard(db, sql`EXISTS(select 1 from ${organizations} where id=${organizationId} and revision=${state.revision})`),
    guard(
      db,
      sql`NOT EXISTS(select 1 from ${deliveries} where organization_id=${organizationId} and post=${post.id} and state!='cancelled')`
    ),
    ...writes
  ]
}

export async function applyResult(
  db: D1Database,
  organizationId: string,
  event: z.infer<typeof delivered>,
  now = new Date()
) {
  const orm = drizzle(db)

  const current = await orm
    .select()
    .from(deliveries)
    .where(
      and(
        eq(deliveries.organizationId, organizationId),
        eq(deliveries.id, event.delivery),
        eq(deliveries.workspaceId, event.workspaceId),
        eq(deliveries.post, event.post)
      )
    )
    .get()

  if (!current || !["failed", "published", "needs_review"].includes(current.state)) {
    return []
  }

  const state = await organizationRepository(db, organizationId, undefined, {
    resource: "posts",
    workspaceId: event.workspaceId,
    id: event.post,
    selected: ["posts", "alerts"]
  }).open("", false)

  const next = structuredClone(state.document)
  const post = next.posts[0]

  if (
    !post ||
    !["Approved", "Scheduled"].includes(post.status) ||
    !post.channels.includes(current.platform) ||
    channelVersion(post, current.platform) !== current.content
  ) {
    return []
  }

  const jobs = await orm
    .select()
    .from(deliveries)
    .where(
      and(
        eq(deliveries.organizationId, organizationId),
        eq(deliveries.publication, current.publication),
        eq(deliveries.platform, current.platform)
      )
    )

  const failed = jobs.some((j) => j.state === "failed" || j.state === "needs_review")
  const done = jobs.every((j) => j.state === "published")

  if (!failed && !done) {
    return []
  }

  let detail = "Simulated delivery"

  if (failed) {
    detail = jobs.some((j) => j.state === "needs_review")
      ? "Check the delivery before trying again."
      : "Delivery failed. Check the account and try again."

    if (jobs.every((j) => j.state !== "needs_review" && (j.state !== "failed" || j.retryable))) {
      detail = "Delivery failed. Outstand will retry automatically."
    }
  }

  const rejected = jobs
    .filter((j) => j.state === "failed" && !j.retryable)
    .map((j) => ({ id: j.id, attempt: j.attempt, accountId: j.destination }))

  const previous = post.delivery?.[current.platform]

  if (
    previous?.revision === post.revision &&
    previous.detail === detail &&
    JSON.stringify(previous.rejected ?? []) === JSON.stringify(rejected)
  ) {
    return []
  }

  post.delivery = {
    ...post.delivery,
    [current.platform]: {
      status: done ? "Published" : "Failed",
      detail,
      corrections: previous?.revision === post.revision ? previous.corrections : undefined,
      rejected: rejected.length ? rejected : undefined,
      revision: post.revision
    }
  }

  if (done && !post.date) {
    post.date = now.toISOString()
  }

  if (
    post.channels.every(
      (c) => post.delivery?.[c]?.status === "Published" && post.delivery[c].revision === post.revision
    )
  ) {
    post.status = "Published"

    if (post.format === "Article" && current.url) {
      post.variants.link = current.url
    }
  }

  record(
    next,
    "Outstand",
    {
      workspaceId: post.workspaceId,
      post: post.id,
      action: "Publishing",
      target: activityTargets.post,
      detail: (done ? "published " : "couldn’t publish ") + post.title + " on " + current.platform
    },
    { event: "Publishing results", kind: done ? "Published" : "Failed", action: "View post" },
    now.toISOString()
  )

  const statements = [
    guard(
      db,
      sql`exists(select 1 from ${deliveries} where organization_id=${organizationId} and id=${current.id} and state=${current.state} and attempt=${current.attempt})`
    ),
    ...resourceStatements(db, organizationId, commitFor(state, next))
  ]

  if (done && post.format !== "Article") {
    statements.push(...(await publishedCampaigns(db, organizationId, post, current.platform, now.getTime())))
  }

  if (failed && enabled(next.preferences, post.workspaceId, "Publishing results", "Email")) {
    const recipient = await organizationRecipient(db, organizationId)

    if (recipient) {
      statements.push(
        capture(db, {
          organizationId,
          workspaceId: post.workspaceId,
          id: "publishing-" + current.attempt,
          recipient,
          created: now.getTime(),
          topic: "publishing",
          subject: "Check the " + current.platform + " post",
          content: post.title + "\n\n" + detail
        })
      )
    }
  }

  return statements
}
