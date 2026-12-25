import { and, eq, gt, sql, lte, isNull, or, inArray } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { eligibleToSend } from "../../application/deliveryPolicy.ts"
import { runDue, type DeliveryStore } from "../../application/dispatch.ts"
import { workspaceGrants } from "../../db/schema.ts"
import {
  deliveryAttempts,
  deliveries,
  accounts as samples,
  providerAccounts,
  organizationProjection,
  organizationMembers,
  posts
} from "../../db/schema.ts"
import { channelVersion } from "../../domain/approval.ts"
import { postSchema, organizationSchema } from "../../domain/model.ts"
import { destinationError } from "../../domain/posts.ts"
import { matchesAccount } from "../../domain/scheduling.ts"
import { enqueue } from "./outbox.server.ts"
import { prepared } from "./prepared.server.ts"
import { sandboxPublisher } from "./simulatedPublishing.server.ts"
import { atomic, guard } from "./transactions.server.ts"

function dueCondition(now: number) {
  return and(
    or(
      and(inArray(deliveries.state, ["pending", "held", "unknown"]), lte(deliveries.due, now)),
      and(eq(deliveries.state, "sending"), lte(deliveries.leaseUntil, now))
    ),
    or(isNull(deliveries.leaseUntil), lte(deliveries.leaseUntil, now))
  )
}

const leaseMs = 60000

export function deliveryStore(db: D1Database): DeliveryStore {
  const orm = drizzle(db)

  return {
    async due(now, limit) {
      return orm
        .select({ organizationId: deliveries.organizationId, id: deliveries.id })
        .from(deliveries)
        .where(dueCondition(now))
        .orderBy(deliveries.due, deliveries.id)
        .limit(limit)
    },
    async claim({ organizationId, id }, now) {
      const token = crypto.randomUUID()
      const selected = and(eq(deliveries.organizationId, organizationId), eq(deliveries.id, id))

      const [claim] = await orm.batch([
        orm
          .update(deliveries)
          .set({
            lease: token,
            leaseUntil: now + leaseMs,
            state: sql`case when state in ('sending','unknown') then 'unknown' else 'sending' end`
          })
          .where(and(selected, dueCondition(now)))
          .returning(),
        orm
          .update(deliveryAttempts)
          .set({
            state: sql`(select state from ${deliveries} where ${selected})`,
            updated: now
          })
          .where(
            and(
              eq(deliveryAttempts.organizationId, organizationId),
              eq(deliveryAttempts.delivery, id),
              sql`${deliveryAttempts.id}=(select attempt from ${deliveries} where ${selected} and lease=${token})`
            )
          )
      ])

      const job = claim[0]

      return job?.lease ? { ...job, lease: job.lease } : null
    },
    async check(job, now) {
      const { organizationId, post, workspaceId, actor } = job
      const demo = actor === "sample" && /^(demo|preview):/.test(organizationId)

      const [current, profiles] = await orm.batch([
        orm
          .select({
            data: posts.data,
            paused: sql<
              string | null
            >`(SELECT value FROM json_each(${organizationProjection.settings},'$.preferences') where key=${"paused-" + workspaceId})`,
            allowed: sql<number>`EXISTS(SELECT 1 FROM ${organizationMembers} m WHERE m.organization_id=${posts.organizationId} AND m.user_id=${actor} AND
 (m.role IN ('Owner','Admin') OR EXISTS(SELECT 1 FROM ${workspaceGrants} g WHERE g.organization_id=m.organization_id AND g.user_id=m.user_id AND g.workspace_id=${workspaceId} AND g.role IN ('Admin','Editor'))))`
          })
          .from(posts)
          .innerJoin(organizationProjection, eq(organizationProjection.organizationId, posts.organizationId))
          .where(and(eq(posts.organizationId, organizationId), eq(posts.id, post))),
        demo
          ? orm
              .select({ data: samples.data })
              .from(samples)
              .where(and(eq(samples.organizationId, organizationId), eq(samples.workspaceId, workspaceId)))
          : orm
              .select({ data: providerAccounts.data })
              .from(providerAccounts)
              .where(
                and(eq(providerAccounts.organizationId, organizationId), eq(providerAccounts.workspaceId, workspaceId))
              )
      ])

      const row = current[0]

      if (!row || (!demo && !row.allowed)) {
        return "cancelled"
      }

      const record = postSchema.parse(JSON.parse(row.data))

      if (
        record.workspaceId !== workspaceId ||
        channelVersion(record, job.platform) !== job.content ||
        !record.channels.includes(job.platform) ||
        !["Scheduled", "Approved", "On hold"].includes(record.status)
      ) {
        return "cancelled"
      }

      const accounts = organizationSchema.shape.accounts.parse(profiles.map((r) => JSON.parse(r.data)))
      const account = accounts.find((a) => a.id === job.destination)

      if (
        !account ||
        row.paused === "yes" ||
        !eligibleToSend(record, account, now) ||
        destinationError(record, job.platform)
      ) {
        return "held"
      }

      if (account.platform !== job.platform || !matchesAccount(record, account, accounts)) {
        return "cancelled"
      }

      return "send"
    },
    async finish(job, outcome, now) {
      const { organizationId, id, attempt, lease } = job
      const retryable = outcome.state === "failed" && outcome.retryable && job.retries < 5
      const delay = retryable ? 30000 * 2 ** job.retries : 60000

      const attemptState = {
        published: "confirmed",
        failed: "rejected",
        cancelled: "rejected",
        unknown: "unknown",
        needs_review: "unknown",
        held: "pending"
      }[outcome.state]

      const result = await atomic(db, [
        prepared(
          db,
          drizzle(db)
            .update(deliveries)
            .set({
              state: outcome.state,
              retryable: Number(retryable),
              due: outcome.state === "published" || outcome.state === "cancelled" ? sql`due` : now + delay,
              url: outcome.state === "published" ? outcome.url : null,
              lease: null,
              leaseUntil: null
            })
            .where(
              and(
                eq(deliveries.organizationId, organizationId),
                eq(deliveries.id, id),
                eq(deliveries.lease, lease),
                eq(deliveries.attempt, attempt),
                gt(deliveries.leaseUntil, now)
              )
            )
        ),
        guard(db, sql`changes()=1`),
        prepared(
          db,
          drizzle(db)
            .update(deliveryAttempts)
            .set({ state: attemptState, updated: now })
            .where(
              and(
                eq(deliveryAttempts.organizationId, organizationId),
                eq(deliveryAttempts.delivery, id),
                eq(deliveryAttempts.id, attempt)
              )
            )
        ),
        guard(db, sql`changes()=1`),
        enqueue(
          db,
          organizationId,
          "delivery." + outcome.state,
          { delivery: id, attempt, post: job.post, workspaceId: job.workspaceId, platform: job.platform },
          attempt + "-" + outcome.state,
          now
        )
      ])

      return !!result
    }
  }
}

export function runSimulation(db: D1Database, clock = Date.now) {
  return runDue(deliveryStore(db), sandboxPublisher(db), () => new Date(clock()))
}
