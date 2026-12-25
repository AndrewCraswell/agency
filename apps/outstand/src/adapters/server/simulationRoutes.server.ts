import { and, eq, desc } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { hash } from "../../application/deliveryPolicy.ts"
import {
  deliveries,
  deliveryFaults,
  observations,
  outbox,
  simulatedReceipts,
  providerReceipts,
  inboxReceipts
} from "../../db/schema.ts"
import { accountObservation } from "../../domain/analytics.ts"
import { incoming, acceptsMessage } from "../../domain/engagement.ts"
import { accountFor } from "./accountSource.server.ts"
import { accountHealth, billing } from "./background.server.ts"
import { problem, reply } from "./http.server.ts"
import { importInbox } from "./localInbox.server.ts"
import { messages } from "./mailbox.server.ts"
import { enqueue, replay } from "./outbox.server.ts"

const event = z.discriminatedUnion("topic", [
  accountObservation.extend({ topic: z.literal("metrics") }),
  incoming.extend({ topic: z.literal("message") }),
  billing.extend({ topic: z.literal("billing") }),
  accountHealth.extend({ topic: z.literal("health") })
])

export async function simulationRoutes(request: Request, db: D1Database, organizationId: string, importedBy?: string) {
  const path = new URL(request.url).pathname
  const orm = drizzle(db)

  const report = /^\/api\/local\/reports\/([\w-]+)\/deliveries$/.exec(path)?.[1]

  if (request.method === "GET" && report) {
    const { deliveryHistory } = await import("./reportMail.server.ts")

    return deliveryHistory(db, organizationId, report)
  }

  if (request.method === "GET" && path === "/api/local/mail") {
    return reply({ messages: await messages(db, organizationId, Date.now()) })
  }

  if (request.method === "GET" && path === "/api/local/jobs") {
    return reply({
      jobs: await orm
        .select()
        .from(outbox)
        .where(eq(outbox.organizationId, organizationId))
        .orderBy(desc(outbox.created))
        .limit(100)
    })
  }

  if (request.method === "GET" && path === "/api/local/observations") {
    const history = await orm
      .select({ data: observations.data })
      .from(observations)
      .where(eq(observations.organizationId, organizationId))
      .orderBy(desc(observations.observedAt))
      .limit(100)

    return reply({ rows: history.map((item) => accountObservation.parse(JSON.parse(item.data))) })
  }

  if (request.method === "GET" && path === "/api/local/replies") {
    return reply({
      receipts: await orm
        .select()
        .from(inboxReceipts)
        .where(eq(inboxReceipts.organizationId, organizationId))
        .orderBy(desc(inboxReceipts.created))
        .limit(100)
    })
  }

  if (request.method === "GET" && path === "/api/local/deliveries") {
    const post = new URL(request.url).searchParams.get("post")

    const records = await orm
      .select({
        id: deliveries.id,
        post: deliveries.post,
        platform: deliveries.platform,
        accountId: deliveries.destination,
        state: deliveries.state,
        retries: deliveries.retries,
        content: deliveries.content,
        url: simulatedReceipts.url,
        remoteId: providerReceipts.remoteId,
        platformPostId: providerReceipts.platformPostId,
        request: providerReceipts.request
      })
      .from(deliveries)
      .leftJoin(
        providerReceipts,
        and(
          eq(providerReceipts.organizationId, deliveries.organizationId),
          eq(providerReceipts.delivery, deliveries.id)
        )
      )
      .leftJoin(
        simulatedReceipts,
        and(
          eq(simulatedReceipts.organizationId, deliveries.organizationId),
          eq(simulatedReceipts.delivery, deliveries.id)
        )
      )
      .where(and(eq(deliveries.organizationId, organizationId), post ? eq(deliveries.post, post) : undefined))
      .orderBy(desc(deliveries.due))
      .limit(100)

    return reply({
      deliveries: records.map((row) => ({
        ...row,
        content: JSON.parse(row.content),
        request: row.request ? JSON.parse(row.request) : null
      }))
    })
  }

  const fault = /^\/api\/local\/deliveries\/([\w-]+)\/faults$/.exec(path)?.[1]

  if (request.method === "POST" && fault) {
    const result = z
      .strictObject({ outcome: z.enum(["retry", "reject", "timeout"]) })
      .safeParse(await request.json().catch(() => null))

    if (!result.success) {
      return problem("Choose a simulated outcome.", 422)
    }

    const row = await orm
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(
        and(eq(deliveries.id, fault), eq(deliveries.organizationId, organizationId), eq(deliveries.state, "pending"))
      )
      .get()

    if (!row) {
      return problem("Choose a pending delivery.", 409)
    }

    const saved = await orm
      .insert(deliveryFaults)
      .values({ organizationId, delivery: fault, outcome: result.data.outcome })
      .onConflictDoNothing()
      .returning()
      .get()

    return saved ? reply({ id: fault }, 201) : problem("This delivery already has a simulated outcome.", 409)
  }

  if (request.method === "POST" && path === "/api/local/inbox") {
    return importInbox(request, db, organizationId, importedBy)
  }

  if (request.method === "POST" && path === "/api/local/events") {
    const parsed = event.safeParse(await request.json().catch(() => null))

    if (!parsed.success) {
      return problem("Check the event.", 422)
    }

    if (parsed.data.topic === "metrics") {
      const row = parsed.data
      const account = await accountFor(db, organizationId, row.workspaceId, row.accountId, row.post)

      if (
        !account ||
        account.platform !== row.channel ||
        account.state !== "Connected" ||
        Date.parse(row.observedAt) > Date.now()
      ) {
        return problem("Check the post, account and measurement time.", 422)
      }
    }

    if (parsed.data.topic === "message") {
      const row = parsed.data
      const account = await accountFor(db, organizationId, row.workspaceId, row.accountId, row.post)

      if (!account || !acceptsMessage(account, row.kind) || Date.parse(row.at) > Date.now()) {
        return problem("Check the post, account, message type and date.", 422)
      }
    }

    const { topic, ...payload } = parsed.data

    const id = await hash(
      JSON.stringify(
        "observedAt" in payload
          ? [topic, payload.accountId, payload.post, Date.parse(payload.observedAt)]
          : [
              topic,
              "accountId" in payload ? payload.accountId : "plan",
              "thread" in payload ? payload.thread : "",
              payload.sequence
            ]
      )
    )

    const job = topic === "message" ? { ...payload, importedBy } : payload
    await enqueue(db, organizationId, topic, job, id).run()

    const saved = await orm
      .select()
      .from(outbox)
      .where(and(eq(outbox.organizationId, organizationId), eq(outbox.id, id)))
      .get()

    if (saved?.payload !== JSON.stringify(job)) {
      return problem("This event already exists.", 409)
    }

    return reply({ id }, 202)
  }

  const id = /^\/api\/local\/jobs\/([\w-]+)\/replays$/.exec(path)?.[1]

  if (request.method === "POST" && id) {
    return (await replay(db, organizationId, id))
      ? reply({ id }, 202)
      : problem("Only failed jobs can be retried.", 409)
  }

  return problem("Unknown route.", 404)
}
