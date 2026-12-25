import { and, eq, isNull, sql, or, lte } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import type { z } from "zod"
import type { publicationInput } from "../../application/deliveryPolicy.ts"
import type { Snapshot } from "../../application/ports"
import { resolveDestination } from "../../application/publicationPlan.ts"
import { commitFor, type Key } from "../../application/resourceChanges.ts"
import { deliveries as jobs, reservations, publications } from "../../db/schema.ts"
import type { Organization } from "../../domain/model"
import { addDelivery, insertAttempt } from "./enqueue.server.ts"
import type { Access } from "./organizationRoutes.server"
import { prepared } from "./prepared.server.ts"
import { guard, resourceStatements, unchanged } from "./transactions.server.ts"

export function deliveryProjection(
  root: string,
  row: {
    id: string
    destination: string
    version: string
    state: string
    attempt: string
    due: number
    url?: string | null
  }
) {
  return {
    id: row.id,
    target: { destinationId: row.destination, contentVersion: row.version },
    state: row.state,
    remoteUrl: row.url ?? undefined,
    latestAttempt: root + "/deliveries/" + row.id + "/attempts/" + row.attempt,
    dueAt: new Date(row.due).toISOString(),
    attempts: root + "/deliveries/" + row.id + "/attempts"
  }
}

export async function publication(access: Access, root: string, id: string, workspaces: string[]) {
  const { db, organizationId } = access

  const rows = await drizzle(db)
    .select({
      id: jobs.id,
      post: jobs.post,
      destination: jobs.destination,
      version: jobs.version,
      state: jobs.state,
      attempt: jobs.attempt,
      due: jobs.due,
      url: jobs.url
    })
    .from(jobs)
    .where(
      and(
        eq(jobs.organizationId, organizationId),
        eq(jobs.publication, id),
        sql`${jobs.workspaceId} IN (SELECT value FROM json_each(${JSON.stringify(workspaces)}))`
      )
    )
    .orderBy(sql`rowid`)

  if (rows.length) {
    return { id, postId: rows[0].post, deliveries: rows.map((row) => deliveryProjection(root, row)) }
  }
}

export async function preparePublication(
  access: Access,
  view: Organization,
  root: string,
  data: z.infer<typeof publicationInput>,
  revision: number,
  now: number
) {
  const { db, organizationId, actor } = access
  const { postId, targets, reservationBatchId } = data
  const id = crypto.randomUUID()
  const statements: D1PreparedStatement[] = []
  const deliveries = []
  const post = view.posts.find((row) => row.id === postId)

  if (!post) {
    return "missing"
  }

  statements.push(
    prepared(
      db,
      drizzle(db)
        .insert(publications)
        .values({
          organizationId,
          id,
          workspaceId: post.workspaceId,
          created: now,
          post: postId,
          actor: actor?.user ?? "sample"
        })
    )
  )

  const keys: Key[] = [
    { kind: "posts", id: postId },
    { kind: "preferences", id: "paused-" + post.workspaceId }
  ]

  for (const target of targets) {
    const row = await resolveDestination(view, postId, target, now)

    if (!row) {
      return "conflict"
    }

    keys.push({ kind: "accounts", id: row.account.id })
    let due = now

    if (reservationBatchId) {
      const reservation = await drizzle(db)
        .select({ id: reservations.id, instant: reservations.instant })
        .from(reservations)
        .where(
          and(
            eq(reservations.organizationId, organizationId),
            eq(reservations.batch, reservationBatchId),
            eq(reservations.post, postId),
            eq(reservations.destination, target.destinationId),
            eq(reservations.version, target.contentVersion),
            isNull(reservations.publication)
          )
        )
        .get()

      if (!reservation || reservation.instant <= now) {
        return "conflict"
      }

      due = reservation.instant
      statements.push(
        prepared(
          db,
          drizzle(db)
            .update(reservations)
            .set({ publication: id })
            .where(
              and(
                eq(reservations.organizationId, organizationId),
                eq(reservations.id, reservation.id),
                isNull(reservations.publication)
              )
            )
        ),
        guard(db, sql`changes()=1`)
      )
    }

    const job = addDelivery(
      db,
      organizationId,
      actor?.user ?? "sample",
      id,
      postId,
      post.workspaceId,
      target,
      row.account.platform,
      row.content,
      due,
      now
    )

    statements.push(...job.statements)
    deliveries.push(deliveryProjection(root, job.row))
  }

  statements.unshift(unchanged(db, organizationId, revision, keys))

  return { workspaceId: post.workspaceId, body: { id, postId, deliveries }, statements }
}

export async function retry(
  access: Access,
  state: Snapshot,
  view: Organization,
  deliveryId: string,
  now: number,
  attempt: string | null
) {
  const { db, organizationId } = access

  const job = await drizzle(db)
    .select({
      workspaceId: jobs.workspaceId,
      post: jobs.post,
      platform: jobs.platform,
      destination: jobs.destination,
      version: jobs.version,
      attempt: jobs.attempt
    })
    .from(jobs)
    .where(and(eq(jobs.organizationId, organizationId), eq(jobs.id, deliveryId)))
    .get()

  if (!job || !view.workspaces.some((c) => c.id === job.workspaceId)) {
    return "missing"
  }

  if (attempt !== null && attempt !== '"' + job.attempt + '"') {
    return "stale_attempt"
  }

  if (
    !(await resolveDestination(view, job.post, { destinationId: job.destination, contentVersion: job.version }, now))
  ) {
    return "conflict"
  }

  const id = crypto.randomUUID()
  const next = structuredClone(state.document)
  const result = next.posts.find((post) => post.id === job.post)?.delivery?.[job.platform]
  const writes = []

  // Retire this action atomically so another tab also sees the queued retry on refresh.
  if (result?.rejected?.some((item) => item.attempt === job.attempt)) {
    result.rejected = result.rejected.filter((item) => item.attempt !== job.attempt)

    if (!result.rejected.length) {
      result.detail = "Retry queued."
    }

    writes.push(...resourceStatements(db, organizationId, commitFor(state, next)))
  }

  return {
    workspaceId: job.workspaceId,
    body: { id, deliveryId, state: "pending" },
    statements: [
      prepared(
        db,
        drizzle(db)
          .update(jobs)
          .set({ state: "pending", due: now, attempt: id, retryable: 0, retries: sql`min(${jobs.retries}+1,5)` })
          .where(
            and(
              eq(jobs.organizationId, organizationId),
              eq(jobs.id, deliveryId),
              eq(jobs.attempt, job.attempt),
              eq(jobs.state, "failed"),
              or(eq(jobs.retryable, 0), lte(jobs.due, now))
            )
          )
      ),
      guard(db, sql`changes()=1`),
      insertAttempt(db, organizationId, deliveryId, id, now),
      ...writes
    ]
  }
}
