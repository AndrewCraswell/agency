import { and, eq, lte, sql, or } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { outbox, simulatedEvents } from "../../db/schema.ts"
import { prepared } from "./prepared.server.ts"
import { atomic, guard } from "./transactions.server.ts"

export function enqueue<Payload extends object>(
  db: D1Database,
  organizationId: string,
  topic: string,
  payload: Payload,
  id: string = crypto.randomUUID(),
  now = Date.now()
) {
  return prepared(
    db,
    drizzle(db)
      .insert(outbox)
      .values({ organizationId, id, topic, payload: JSON.stringify(payload), created: now, due: now })
      .onConflictDoNothing()
  )
}

type Event = typeof outbox.$inferSelect

type Effect = (job: Event) => Promise<D1PreparedStatement[] | "waiting">

const ready = (now: number) =>
  or(
    and(eq(outbox.state, "pending"), lte(outbox.due, now)),
    and(eq(outbox.state, "running"), lte(outbox.leaseUntil, now))
  )

const match = (job: Pick<Event, "organizationId" | "id">) =>
  and(eq(outbox.organizationId, job.organizationId), eq(outbox.id, job.id))

export async function drain(db: D1Database, effect: Effect, clock = Date.now, limit = 24) {
  const orm = drizzle(db)

  const due = await orm
    .select({ organizationId: outbox.organizationId, id: outbox.id })
    .from(outbox)
    .where(ready(clock()))
    .orderBy(outbox.due, outbox.id)
    .limit(limit)

  let completed = 0

  for (const ref of due) {
    const lease = crypto.randomUUID()
    const now = clock()

    const job = await orm
      .update(outbox)
      .set({ lease, state: "running", leaseUntil: now + 60000, attempts: sql`attempts+1` })
      .where(and(match(ref), ready(now)))
      .returning()
      .get()

    if (!job) {
      continue
    }

    const owned = () => and(match(ref), eq(outbox.lease, lease), sql`lease_until>${clock()}`)

    try {
      const statements = await effect(job)

      if (statements === "waiting") {
        await orm
          .update(outbox)
          .set({ lease: null, leaseUntil: null, state: "pending", attempts: 0, due: clock() + 30000 })
          .where(owned())
        continue
      }

      const { id, organizationId, topic, payload } = job

      const done = await atomic(db, [
        prepared(
          db,
          orm
            .update(outbox)
            .set({ state: "completed", completed: clock(), lease: null, leaseUntil: null, error: null })
            .where(owned())
        ),
        guard(db, sql`changes()=1`),
        ...statements,
        prepared(db, orm.insert(simulatedEvents).values({ organizationId, id, topic, payload, created: clock() }))
      ])

      if (done) {
        completed++
        continue
      }
    } catch {
      // Never persist provider bodies, credentials or message contents as failure details.
    }

    await orm
      .update(outbox)
      .set({
        state: job.attempts >= 5 ? "dead" : "pending",
        error: "handler_failed",
        lease: null,
        leaseUntil: null,
        due: clock() + Math.min(900000, 1000 * 2 ** job.attempts)
      })
      .where(owned())
  }

  return completed
}

export async function replay(db: D1Database, organizationId: string, id: string) {
  const result = await drizzle(db)
    .update(outbox)
    .set({ state: "pending", error: null, due: Date.now(), attempts: 0 })
    .where(and(match({ organizationId, id }), eq(outbox.state, "dead")))

  return result.meta.changes === 1
}
