import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { hash } from "../../application/deliveryPolicy.ts"
import {
  channelLinks,
  deliveries,
  providerReceipts,
  simulatedEvents,
  simulatedChannels,
  posts
} from "../../db/schema.ts"
import { enqueue } from "./outbox.server.ts"
import { prepared } from "./prepared.server.ts"
import { guard } from "./transactions.server.ts"

export async function planAnalytics(db: D1Database, organizationId: string, now: number) {
  const links = await drizzle(db).select().from(channelLinks).where(eq(channelLinks.organizationId, organizationId))

  return links.map(({ workspaceId, profile }) =>
    enqueue(
      db,
      organizationId,
      "analytics.sync",
      { workspaceId, profile },
      "analytics-" + profile + "-" + Math.floor(now / 3600000),
      now
    )
  )
}

const request = z.object({ workspaceId: z.string(), profile: z.string() })
const checkpoint = z.object({ cursor: z.string().min(1) })

export async function syncAnalytics(db: D1Database, organizationId: string, payload: string, now: Date) {
  const { workspaceId, profile } = request.parse(JSON.parse(payload))
  const orm = drizzle(db)

  const entries = await orm
    .select({
      post: deliveries.post,
      channel: deliveries.platform,
      accountId: deliveries.destination,
      published: deliveries.due,
      remoteId: providerReceipts.remoteId,
      platformPostId: providerReceipts.platformPostId,
      platform: simulatedChannels.platform
    })
    .from(deliveries)
    .innerJoin(
      providerReceipts,
      and(eq(deliveries.id, providerReceipts.delivery), eq(providerReceipts.organizationId, deliveries.organizationId))
    )
    .innerJoin(
      channelLinks,
      and(
        eq(channelLinks.organizationId, deliveries.organizationId),
        eq(channelLinks.workspaceId, deliveries.workspaceId)
      )
    )
    .innerJoin(
      simulatedChannels,
      and(eq(simulatedChannels.profile, channelLinks.profile), eq(simulatedChannels.id, deliveries.destination))
    )
    .innerJoin(posts, and(eq(deliveries.organizationId, posts.organizationId), eq(deliveries.post, posts.id)))
    .where(
      and(
        eq(deliveries.organizationId, organizationId),
        eq(deliveries.workspaceId, workspaceId),
        eq(channelLinks.profile, profile),
        eq(deliveries.state, "published"),
        eq(simulatedChannels.state, "connected"),
        sql`json_extract(${posts.data},'$.status')='Published'`
      )
    )

  if (!entries.length) {
    return []
  }

  const id = "analytics-cursor-" + profile
  const key = and(eq(simulatedEvents.organizationId, organizationId), eq(simulatedEvents.id, id))
  const previous = await orm.select().from(simulatedEvents).where(key).get()

  const cursor =
    previous && now.getTime() - previous.created < 6 * 86400000
      ? checkpoint.parse(JSON.parse(previous.payload)).cursor
      : undefined

  const { readMetrics, localMeasurements } = await import("./zernioMetrics.server.ts")
  const result = await readMetrics(profile, workspaceId, entries, now, cursor, localMeasurements(profile, entries, now))

  const jobs = await Promise.all(
    result.rows.map(async (row) =>
      enqueue(
        db,
        organizationId,
        "metrics",
        row,
        await hash(JSON.stringify(["metrics", row.accountId, row.post, Date.parse(row.observedAt)])),
        now.getTime()
      )
    )
  )

  const next = { payload: JSON.stringify({ cursor: result.cursor }), created: now.getTime() }

  const save = previous
    ? orm
        .update(simulatedEvents)
        .set(next)
        .where(and(key, eq(simulatedEvents.payload, previous.payload), eq(simulatedEvents.created, previous.created)))
    : orm
        .insert(simulatedEvents)
        .values({ organizationId, id, topic: "analytics.cursor", ...next })
        .onConflictDoNothing()

  return [prepared(db, save), guard(db, sql`changes()=1`), ...jobs]
}
