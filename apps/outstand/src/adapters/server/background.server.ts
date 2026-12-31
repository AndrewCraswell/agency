import { and, eq, sql, lte, lt } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { OrganizationService } from "../../application/organization.ts"
import {
  outbox,
  organizationMembers,
  channelLinks,
  deliveries,
  simulatedChannels,
  posts,
  organizationProperties,
  organizations,
  resourceVersions
} from "../../db/schema.ts"
import { mailbox } from "../../db/schema.ts"
import { pendingFor } from "../../domain/approval.ts"
import { activeStep, editors, stepIndex } from "../../domain/approvalSteps.ts"
import { postSchema } from "../../domain/model.ts"
import { activityTargets } from "../activityTargets.ts"
import { planAnalytics, syncAnalytics } from "./analyticsSync.server.ts"
import { runSimulation } from "./deliveryWorker.server.ts"
import { conversationEvent } from "./engagement.server.ts"
import { insertAttempt } from "./enqueue.server.ts"
import { planMessages, reportMessage } from "./notifications.server.ts"
import { ingest } from "./observations.server.ts"
import { organizationRepository } from "./organizationRepository.server.ts"
import { organizationResources } from "./organizationResources.server.ts"
import { drain } from "./outbox.server.ts"
import { prepared } from "./prepared.server.ts"
import { resumeSchedule, applyResult, delivered, waiting } from "./scheduleEvents.server.ts"
import { syncChannels } from "./simulation.server.ts"
import { atomic, guard } from "./transactions.server.ts"

export const billing = z.strictObject({
  plan: z.enum(["Starter", "Pro", "Cancelled"]),
  result: z.enum(["paid", "declined"]),
  sequence: z.number().int().positive()
})

export const accountHealth = z.strictObject({
  accountId: z.string().min(1),
  state: z.enum(["connected", "disconnected", "parked"]),
  sequence: z.number().int().positive()
})

async function retryDue(db: D1Database, now: number) {
  const orm = drizzle(db)

  const due = and(
    eq(deliveries.state, "failed"),
    eq(deliveries.retryable, 1),
    lt(deliveries.retries, 5),
    lte(deliveries.due, now)
  )

  const jobs = await orm
    .select({ id: deliveries.id, organizationId: deliveries.organizationId, attempt: deliveries.attempt })
    .from(deliveries)
    .where(due)
    .orderBy(deliveries.due)
    .limit(12)

  for (const job of jobs) {
    const attempt = crypto.randomUUID()
    await atomic(db, [
      prepared(
        db,
        orm
          .update(deliveries)
          .set({ attempt, state: "pending", retryable: 0, retries: sql`retries+1` })
          .where(
            and(
              due,
              eq(deliveries.organizationId, job.organizationId),
              eq(deliveries.id, job.id),
              eq(deliveries.attempt, job.attempt)
            )
          )
      ),
      guard(db, sql`changes()=1`),
      insertAttempt(db, job.organizationId, job.id, attempt, now)
    ])
  }
}

export async function background(db: D1Database, clock = Date.now) {
  const now = clock()
  const orm = drizzle(db)
  const bucket = Math.floor(now / 300000)
  await orm
    .insert(outbox)
    .select(
      sql`select organization_id,${"maintenance-" + bucket},'maintenance','{}',${now},'pending',0,null,null,null,${now},null from ${organizationMembers} where role='Owner' and exists(select 1 from ${posts} p where p.organization_id=${organizationMembers}.organization_id union all select 1 from ${channelLinks} l where l.organization_id=${organizationMembers}.organization_id union all select 1 from reports r where r.organization_id=${organizationMembers}.organization_id)`
    )
    .onConflictDoNothing()

  const events = await drain(
    db,
    async (job) => {
      const { organizationId, topic } = job
      const payload = JSON.parse(job.payload)

      if (topic === "metrics") {
        return ingest(db, organizationId, job.payload, new Date(clock()))
      }

      if (topic === "inbox.reply" || topic === "message") {
        return conversationEvent(db, organizationId, topic, job.payload, new Date(clock()))
      }

      if (topic === "schedule.waiting") {
        return resumeSchedule(db, organizationId, waiting.parse(payload), clock())
      }

      if (["delivery.published", "delivery.needs_review", "delivery.failed"].includes(topic)) {
        return applyResult(db, organizationId, delivered.parse(payload), new Date(clock()))
      }

      if (topic === "report.send") {
        return reportMessage(db, organizationId, job.payload, new Date(clock()))
      }

      if (topic === "analytics.sync") {
        return syncAnalytics(db, organizationId, job.payload, new Date(clock()))
      }

      if (topic === "maintenance") {
        const repository = organizationRepository(db, organizationId)

        const service = new OrganizationService(
          repository,
          organizationResources(db, organizationId),
          () => new Date(clock()),
          activityTargets
        )

        const state = await repository.open("", false)
        const next = await service.checkReminders(state)
        const reports = await service.prepareReports(next, next.revision)

        if ("failure" in reports) {
          throw new Error("Report conflict")
        }

        const links = await orm.select().from(channelLinks).where(eq(channelLinks.organizationId, organizationId))

        return [
          ...links.map((link) => syncChannels(db, link.profile)),
          ...(await planAnalytics(db, organizationId, now)),
          ...(await planMessages(db, organizationId, reports.document, new Date(clock())))
        ]
      }

      if (topic === "reminder") {
        const message = z
          .object({
            recipient: z.email(),
            subject: z.string(),
            post: z.string(),
            round: z.string(),
            step: z.number().int()
          })
          .parse(payload)

        const row = await orm
          .select({ data: posts.data })
          .from(posts)
          .where(and(eq(posts.organizationId, organizationId), eq(posts.id, message.post)))
          .get()

        if (!row) {
          return []
        }

        const post = postSchema.parse(JSON.parse(row.data))
        const step = activeStep(post)

        const members = step?.role
          ? await organizationResources(db, organizationId).roleEmails(post.workspaceId, step.role)
          : undefined

        const eligible =
          post.status === "In review"
            ? step && (members ?? editors(step)).includes(message.recipient) && !step.votes.includes(message.recipient)
            : post.status === "Approved" && pendingFor(post, message.recipient).length

        if (!eligible || post.reviewRound !== message.round || stepIndex(post) !== message.step) {
          return []
        }

        return [
          prepared(
            db,
            orm
              .insert(mailbox)
              .select(
                sql`select ${organizationId},${job.id},workspace_id,${message.recipient},${message.subject},json_extract(data,'$.title'),'reminder',${clock()},null,null from ${posts} where organization_id=${organizationId} and id=${message.post} and json_extract(data,'$.reviewRound')=${message.round} and data=${row.data}`
              )
              .onConflictDoNothing()
          )
        ]
      }

      if (topic === "health" || topic === "billing") {
        const parsed = topic === "health" ? accountHealth.parse(payload) : billing.parse(payload)
        const scope = "accountId" in parsed ? parsed.accountId : "plan"

        const version = and(
          eq(resourceVersions.organizationId, organizationId),
          eq(resourceVersions.kind, topic),
          eq(resourceVersions.id, scope)
        )

        const prior = await orm.select().from(resourceVersions).where(version).get()

        if (prior && prior.modified >= parsed.sequence) {
          return []
        }

        const batch = [
          prepared(
            db,
            orm
              .insert(resourceVersions)
              .values({ organizationId, kind: topic, id: scope, modified: parsed.sequence })
              .onConflictDoUpdate({
                target: [resourceVersions.organizationId, resourceVersions.kind, resourceVersions.id],
                set: { modified: parsed.sequence },
                setWhere: lt(resourceVersions.modified, parsed.sequence)
              })
          ),
          guard(db, sql`changes()=1`)
        ]

        if ("accountId" in parsed) {
          const channel = await orm
            .select({ profile: channelLinks.profile })
            .from(channelLinks)
            .innerJoin(simulatedChannels, eq(channelLinks.profile, simulatedChannels.profile))
            .where(and(eq(channelLinks.organizationId, organizationId), eq(simulatedChannels.id, scope)))
            .get()

          if (!channel) {
            throw new Error("Missing channel")
          }

          batch.push(
            prepared(
              db,
              orm
                .update(simulatedChannels)
                .set({ state: parsed.state })
                .where(and(eq(simulatedChannels.profile, channel.profile), eq(simulatedChannels.id, scope)))
            ),
            syncChannels(db, channel.profile)
          )
        } else if (parsed.result === "paid") {
          const value = parsed.plan === "Cancelled" ? null : parsed.plan
          batch.push(
            prepared(
              db,
              orm
                .insert(organizationProperties)
                .values({ organizationId, kind: "preferences", id: "plan", value })
                .onConflictDoUpdate({
                  target: [
                    organizationProperties.organizationId,
                    organizationProperties.kind,
                    organizationProperties.id
                  ],
                  set: { value }
                })
            )
          )
        }

        batch.push(
          prepared(
            db,
            orm
              .update(organizations)
              .set({ revision: sql`revision+1` })
              .where(eq(organizations.id, organizationId))
          )
        )

        return batch
      }

      return []
    },
    clock
  )

  await retryDue(db, now)
  const processed = await runSimulation(db, clock)

  return { events, processed }
}
