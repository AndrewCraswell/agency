import { and, eq, inArray, sql, isNull } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { resolveInstant, hash, batchInput } from "../../application/deliveryPolicy.ts"
import type { Snapshot } from "../../application/ports"
import { commitFor } from "../../application/resourceChanges.ts"
import { deliveries, deliveryAttempts, reservations, publications, reservationBatches } from "../../db/schema.ts"
import { workspaceZone } from "../../domain/clock.ts"
import { apiProblem } from "./http.server.ts"
import type { Access } from "./organizationRoutes.server"
import { enqueue } from "./outbox.server.ts"
import { prepared } from "./prepared.server.ts"
import { publication } from "./publications.server.ts"
import { atomic, guard, resourceStatements, membershipChecks } from "./transactions.server.ts"

const move = batchInput.shape.slots.element.pick({ localTime: true, zone: true, offset: true })
export const scheduleTag = async (content: string) => '"' + (await hash(content)) + '"'

export async function editSchedule(
  request: Request,
  ctx: Access & { id: string; root: string; state: Snapshot; now: number },
  batch: boolean,
  tag: string
) {
  const { db, id, organizationId, now, actor, headers } = ctx
  const orm = drizzle(db)
  const expected = request.headers.get("If-Match")
  const issue = (status: number, code: string, title: string) => apiProblem(status, code, title, headers)
  const conflict = () => issue(409, "conflict", "This schedule has changed or is already in progress.")

  if (!expected) {
    return issue(428, "precondition_required", "Include the schedule ETag.")
  }

  if (expected !== tag) {
    return issue(412, "precondition_failed", "Refresh this schedule before editing.")
  }

  const statements = [...membershipChecks(db, actor)]

  if (batch) {
    const selected = and(eq(reservations.organizationId, organizationId), eq(reservations.batch, id))
    statements.push(
      guard(db, sql`NOT EXISTS(SELECT 1 FROM ${reservations} WHERE ${selected} AND publication IS NOT NULL)`),
      prepared(
        db,
        orm
          .delete(reservationBatches)
          .where(and(eq(reservationBatches.organizationId, organizationId), eq(reservationBatches.id, id)))
      ),
      guard(db, sql`changes()=1`)
    )
  } else {
    const selected = and(eq(deliveries.organizationId, organizationId), eq(deliveries.publication, id))

    const jobs = await orm
      .select()
      .from(deliveries)
      .where(selected)
      .orderBy(sql`rowid`)

    const job = jobs[0]

    if (!job) {
      return conflict()
    }

    if (jobs.every((row) => row.state === "cancelled") && request.method === "DELETE") {
      return new Response(null, { status: 204 })
    }

    if (jobs.some((row) => !["pending", "held", "failed"].includes(row.state))) {
      return conflict()
    }

    const match = and(
      selected,
      isNull(deliveries.lease),
      sql`exists(select 1 from json_each(${JSON.stringify(jobs.map((row) => [row.id, row.attempt, row.state, row.due]))}) j where json_extract(j.value,'$[0]')=${deliveries.id} and json_extract(j.value,'$[1]')=${deliveries.attempt} and json_extract(j.value,'$[2]')=${deliveries.state} and json_extract(j.value,'$[3]')=${deliveries.due})`
    )

    const before = await publication(ctx, ctx.root, id, [job.workspaceId])

    if (tag !== (await scheduleTag(JSON.stringify(before)))) {
      return conflict()
    }

    const slots = and(eq(reservations.organizationId, organizationId), eq(reservations.publication, id))
    const doc = structuredClone(ctx.state.document)
    const post = doc.posts.find((p) => p.id === job.post)

    const automatic = await orm
      .select({ id: reservations.id })
      .from(reservations)
      .where(and(slots, eq(reservations.batch, id)))
      .get()

    if (request.method === "DELETE") {
      statements.push(
        prepared(db, orm.update(deliveries).set({ state: "cancelled", retryable: 0 }).where(match)),
        guard(db, sql`changes()=${jobs.length}`),
        prepared(
          db,
          orm
            .update(deliveryAttempts)
            .set({ state: "rejected", updated: now })
            .where(
              and(
                eq(deliveryAttempts.organizationId, organizationId),
                inArray(
                  deliveryAttempts.id,
                  jobs.map((j) => j.attempt)
                )
              )
            )
        ),
        prepared(db, orm.delete(reservations).where(slots))
      )

      if (automatic && post?.status === "Scheduled") {
        post.status = "Approved"
        post.date = ""
      }
    } else {
      if (request.headers.get("Content-Type")?.split(";")[0] !== "application/merge-patch+json") {
        return issue(415, "unsupported_media_type", "Use application/merge-patch+json.")
      }

      const parsed = move.safeParse(await request.json().catch(() => null))
      const due = parsed.success ? resolveInstant(parsed.data) : undefined

      if (!parsed.success || !due || due <= now) {
        return issue(422, "invalid_time", "Choose an unambiguous future time.")
      }

      const { localTime, zone, offset } = parsed.data

      if (!post || jobs.some((row) => row.state === "failed")) {
        return conflict()
      }

      if (automatic) {
        if (zone !== workspaceZone(doc.preferences, post.workspaceId)) {
          return conflict()
        }

        post.date = localTime
      }

      statements.push(
        prepared(db, orm.update(deliveries).set({ due }).where(match)),
        guard(db, sql`changes()=${jobs.length}`)
      )
      const existing = await orm.select().from(reservations).where(slots)

      if (existing.length) {
        statements.push(
          prepared(
            db,
            orm
              .update(reservations)
              .set({ localTime, zone, offset: offset ?? null, instant: due })
              .where(slots)
          ),
          guard(db, sql`changes()=${jobs.length}`)
        )
      } else {
        const batchId = crypto.randomUUID()
        statements.push(
          prepared(
            db,
            orm.insert(reservationBatches).values({
              organizationId,
              id: batchId,
              workspaceId: job.workspaceId,
              actor: actor?.user ?? "sample",
              created: now
            })
          )
        )

        for (const row of jobs) {
          statements.push(
            prepared(
              db,
              orm.insert(reservations).values({
                workspaceId: job.workspaceId,
                organizationId,
                id: crypto.randomUUID(),
                batch: batchId,
                post: row.post,
                destination: row.destination,
                version: row.version,
                publication: id,
                instant: due,
                zone,
                localTime,
                offset
              })
            )
          )
        }
      }
    }

    statements.push(
      prepared(
        db,
        orm
          .update(publications)
          .set({ revision: sql`revision+1` })
          .where(and(eq(publications.organizationId, organizationId), eq(publications.id, id)))
      )
    )

    if (automatic && post) {
      statements.push(...resourceStatements(db, organizationId, commitFor(ctx.state, doc)))
    }
  }

  statements.push(
    enqueue(db, organizationId, request.method === "PATCH" ? "schedule.moved" : "schedule.cancelled", { id })
  )

  if (!(await atomic(db, statements))) {
    return conflict()
  }

  headers.delete("ETag")

  return new Response(null, { status: 204, headers })
}
