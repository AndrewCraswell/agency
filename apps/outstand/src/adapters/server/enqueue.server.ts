import { and, eq, inArray, isNull, or, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { versionFor, type Target } from "../../application/deliveryPolicy.ts"
import type { Commit } from "../../application/resourceChanges"
import { organizationMembers, providerAccounts, publications, reservationBatches } from "../../db/schema.ts"
import { deliveries, deliveryAttempts, reservations } from "../../db/schema.ts"
import { channelVersion } from "../../domain/approval.ts"
import { scheduleInstant } from "../../domain/clock.ts"
import { canSchedule, type Identity } from "../../domain/identity.ts"
import { organizationSchema, type Post, type Organization } from "../../domain/model.ts"
import { matchesAccount } from "../../domain/scheduling.ts"
import { enqueue } from "./outbox.server.ts"
import { prepared } from "./prepared.server.ts"
import { guard } from "./transactions.server.ts"

export function addDelivery(
  db: D1Database,
  organizationId: string,
  actor: string,
  publicationId: string,
  post: string,
  workspaceId: string,
  target: Target,
  platform: string,
  content: string,
  due: number,
  now: number
) {
  const id = crypto.randomUUID()
  const attempt = crypto.randomUUID()
  const { destinationId: destination, contentVersion: version } = target

  return {
    row: { id, destination, version, attempt, due, state: "pending" },
    statements: [
      prepared(
        db,
        drizzle(db).insert(deliveries).values({
          organizationId,
          id,
          publication: publicationId,
          post,
          workspaceId,
          actor,
          destination,
          platform,
          version,
          content,
          state: "pending",
          due,
          attempt
        })
      ),
      insertAttempt(db, organizationId, id, attempt, now),
      enqueue(db, organizationId, "delivery.queued", { delivery: id, post, workspaceId, due }, attempt, now)
    ]
  }
}

export function insertAttempt(db: D1Database, organizationId: string, delivery: string, id: string, now: number) {
  return prepared(
    db,
    drizzle(db)
      .insert(deliveryAttempts)
      .values({ organizationId, delivery, id, state: "pending", created: now, updated: now })
  )
}

export async function scheduledJobs(db: D1Database, organizationId: string, batch: Commit, actor?: Identity) {
  const statements: D1PreparedStatement[] = []

  const now = Date.now()
  const sample = /^(demo|preview):/.test(organizationId)
  const posts = [...new Set([...batch.withdrawn, ...batch.schedules.map((s) => s.post.id)])]

  if (posts.length) {
    const orm = drizzle(db)
    const ids = sql`(select value from json_each(${JSON.stringify(posts)}))`
    const selected = and(eq(deliveries.organizationId, organizationId), inArray(deliveries.post, ids))

    const pending = orm
      .select({ attempt: deliveries.attempt })
      .from(deliveries)
      .where(and(selected, inArray(deliveries.state, ["pending", "held"])))

    statements.push(
      prepared(
        db,
        orm
          .update(deliveryAttempts)
          .set({ state: "rejected", updated: now })
          .where(and(eq(deliveryAttempts.organizationId, organizationId), inArray(deliveryAttempts.id, pending)))
      ),
      prepared(
        db,
        orm
          .update(deliveries)
          .set({ state: "cancelled" })
          .where(and(selected, inArray(deliveries.state, ["pending", "held", "failed"])))
      ),
      prepared(
        db,
        orm
          .delete(reservations)
          .where(
            and(
              eq(reservations.organizationId, organizationId),
              inArray(reservations.post, ids),
              or(
                isNull(reservations.publication),
                sql`NOT EXISTS(SELECT 1 FROM ${deliveries} d WHERE d.organization_id=${reservations.organizationId} AND d.publication=${reservations.publication} AND d.state!='cancelled')`
              )
            )
          )
      )
    )
  }

  if (!batch.schedules.length) {
    return statements
  }

  const orm = drizzle(db)

  const owner =
    !sample && (!actor || !canSchedule(actor))
      ? await orm
          .select({ id: organizationMembers.userId })
          .from(organizationMembers)
          .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.role, "Owner")))
          .get()
      : undefined

  const publisher = sample ? "sample" : (owner?.id ?? actor?.user)

  for (const schedule of batch.schedules) {
    const { post, zone } = schedule
    const due = scheduleInstant(post.date, zone)
    const workspaceId = post.workspaceId

    if (!publisher || !due || due <= now) {
      return [guard(db, sql`0`)]
    }

    const ready = await materialize(
      db,
      organizationId,
      post,
      zone,
      publisher,
      due,
      now,
      sample ? schedule.accounts : undefined
    )

    if (ready) {
      statements.push(...ready)
    } else {
      statements.push(
        enqueue(db, organizationId, "schedule.waiting", {
          post: post.id,
          workspaceId,
          zone,
          publisher,
          due,
          revision: post.revision
        })
      )
    }
  }

  return statements
}

export async function materialize(
  db: D1Database,
  organizationId: string,
  post: Post,
  zone: string,
  publisher: string,
  due: number,
  now: number,
  samples?: Organization["accounts"]
) {
  const workspaceId = post.workspaceId
  const orm = drizzle(db)

  const accounts =
    samples ??
    organizationSchema.shape.accounts.parse(
      (
        await orm
          .select({ data: providerAccounts.data })
          .from(providerAccounts)
          .where(
            and(eq(providerAccounts.organizationId, organizationId), eq(providerAccounts.workspaceId, workspaceId))
          )
      ).map((r) => JSON.parse(r.data))
    )

  const matches = accounts.filter((a) => matchesAccount(post, a, accounts))

  if (
    !post.channels.every((platform) => matches.some((a) => a.platform === platform)) ||
    post.accountIds?.some((id) => !matches.some((a) => a.id === id))
  ) {
    return
  }

  const statements: D1PreparedStatement[] = []
  const publication = crypto.randomUUID()
  const parent = { organizationId, workspaceId, actor: publisher, created: now, id: publication }
  statements.push(
    prepared(db, orm.insert(publications).values({ ...parent, post: post.id })),
    prepared(db, orm.insert(reservationBatches).values(parent))
  )

  for (const account of accounts) {
    if (!matchesAccount(post, account, accounts)) {
      continue
    }

    if (post.delivery?.[account.platform]?.status === "Published") {
      continue
    }

    const target = await versionFor(post, account)
    statements.push(
      prepared(
        db,
        orm.insert(reservations).values({
          workspaceId,
          organizationId,
          id: crypto.randomUUID(),
          batch: publication,
          post: post.id,
          publication,
          instant: due,
          destination: account.id,
          version: target.contentVersion,
          localTime: post.date,
          zone
        })
      )
    )

    const job = addDelivery(
      db,
      organizationId,
      publisher,
      publication,
      post.id,
      post.workspaceId,
      target,
      account.platform,
      channelVersion(post, account.platform),
      due,
      now
    )

    statements.push(...job.statements)
  }

  return statements
}
