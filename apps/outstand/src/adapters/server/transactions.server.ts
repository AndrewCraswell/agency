import { and, eq, isNull, lte, sql, type SQL } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import type { Commit, Key } from "../../application/resourceChanges"
import { tables } from "../../db/collections.ts"
import { workspaceGrants } from "../../db/schema.ts"
import {
  activity,
  reportLinks,
  organizationProperties,
  organizations,
  commitChecks,
  reportSnapshots,
  organizationEvents,
  resourceVersions,
  organizationMembers,
  guestReviews
} from "../../db/schema.ts"
import type { Identity } from "../../domain/identity"
import { collections } from "../../domain/model.ts"
import { prepared } from "./prepared.server.ts"

export function guard(db: D1Database, condition: SQL) {
  return prepared(
    db,
    drizzle(db)
      .insert(commitChecks)
      .values({ valid: sql`case when ${condition} then 1 else 0 end` })
  )
}

export function unchanged(db: D1Database, organizationId: string, since: number, keys: Key[]) {
  return guard(
    db,
    sql`NOT EXISTS(SELECT 1 FROM json_each(${JSON.stringify(keys)}) k JOIN ${resourceVersions} v
 ON v.organization_id=${organizationId} AND v.kind=json_extract(k.value,'$.kind') AND v.id=json_extract(k.value,'$.id') WHERE v.modified>${since})`
  )
}

export async function atomic(db: D1Database, statements: D1PreparedStatement[]) {
  try {
    return await db.batch<{ revision: number }>([...statements, prepared(db, drizzle(db).delete(commitChecks))])
  } catch (error) {
    if (
      error instanceof Error &&
      /resource_changed|UNIQUE constraint failed|FOREIGN KEY constraint failed/.test(error.message)
    ) {
      return null
    }

    throw error
  }
}

export function snapshotStatement(
  db: D1Database,
  organizationId: string,
  id: string,
  copy: Commit["snapshots"][number]["copy"]
) {
  const revision = sql`(select coalesce(max(revision),0)+1 from ${reportSnapshots} where organization_id=${organizationId} and report=${id})`

  return prepared(
    db,
    drizzle(db)
      .insert(reportSnapshots)
      .values({ organizationId, report: id, revision, content: JSON.stringify(copy) })
  )
}

export function expireReportLinks(db: D1Database, organizationId: string, report: string, now: number) {
  return prepared(
    db,
    drizzle(db)
      .update(reportLinks)
      .set({ revoked: reportLinks.expires })
      .where(
        and(
          eq(reportLinks.organizationId, organizationId),
          eq(reportLinks.report, report),
          isNull(reportLinks.revoked),
          lte(reportLinks.expires, now)
        )
      )
  )
}

export function activityStatement(db: D1Database, organizationId: string, entry: { id: string; at: string }) {
  return prepared(
    db,
    drizzle(db)
      .insert(activity)
      .values({ organizationId, id: entry.id, at: entry.at, data: JSON.stringify(entry) })
  )
}

export function resourceStatements(db: D1Database, organizationId: string, batch: Commit) {
  const orm = drizzle(db)
  const { since, checks, changes, guestSession } = batch
  const keys = changes.filter((c) => c.kind !== "events").map(({ kind, id }) => ({ kind, id }))
  const statements = [unchanged(db, organizationId, since, [...checks, ...keys])]

  if (guestSession) {
    statements.push(
      guard(
        db,
        sql`EXISTS(SELECT 1 FROM ${guestReviews} WHERE organization_id=${organizationId} AND session=${guestSession} AND revoked IS NULL AND expires>${Date.now()})`
      )
    )
  }

  const first: D1PreparedStatement[] = []
  const workspaceInserts: D1PreparedStatement[] = []
  const beforeResources = statements.length

  for (const { kind, id, value, insert } of changes) {
    if (kind === "profile" || kind === "preferences") {
      const setting = z.string().nullable().parse(value)
      statements.push(
        prepared(
          db,
          orm
            .insert(organizationProperties)
            .values({ organizationId, kind, id, value: setting })
            .onConflictDoUpdate({
              target: [organizationProperties.organizationId, organizationProperties.kind, organizationProperties.id],
              set: { value: setting }
            })
        )
      )
    } else if (kind === "events") {
      statements.push(
        prepared(
          db,
          orm
            .insert(organizationEvents)
            .select(sql`select null,${organizationId},value from json_each(${JSON.stringify(value)}) order by key desc`)
        ),
        prepared(
          db,
          orm
            .delete(organizationEvents)
            .where(
              and(
                eq(organizationEvents.organizationId, organizationId),
                sql`${organizationEvents.sequence} < (select sequence from ${organizationEvents} where organization_id=${organizationId} order by sequence desc limit 1 offset 149)`
              )
            )
        )
      )
    } else if (collections.includes(kind)) {
      const table = tables[kind]
      const row = and(eq(table.organizationId, organizationId), eq(table.id, id))

      if (value === null) {
        statements.push(prepared(db, orm.delete(table).where(row)))
      } else if (insert) {
        const position = insert === "first" ? sql`min(position)-1` : sql`max(position)+1`

        const stmt = prepared(
          db,
          orm.insert(table).values({
            organizationId,
            id,
            position: sql`(select coalesce(${position},0) from ${table} where organization_id=${organizationId})`,
            data: JSON.stringify(value)
          })
        )

        if (kind === "workspaces") {
          if (insert === "first") {
            workspaceInserts.unshift(stmt)
          } else {
            workspaceInserts.push(stmt)
          }
        } else if (insert === "first") {
          first.push(stmt)
        } else {
          statements.push(stmt)
        }
      } else {
        statements.push(
          prepared(
            db,
            orm
              .update(table)
              .set({ data: JSON.stringify(value) })
              .where(row)
          )
        )
      }
    }
  }

  statements.splice(beforeResources, 0, ...workspaceInserts)
  statements.push(...first.reverse())

  for (const { id, copy } of batch.snapshots) {
    statements.push(snapshotStatement(db, organizationId, id, copy))
  }

  for (const entry of batch.activity) {
    statements.push(activityStatement(db, organizationId, entry))
  }

  statements.push(
    prepared(
      db,
      orm
        .insert(resourceVersions)
        .select(sql`SELECT organizations.id,json_extract(k.value,'$.kind'),json_extract(k.value,'$.id'),revision+1
 FROM ${organizations},json_each(${JSON.stringify(keys)}) k WHERE organizations.id=${organizationId}`)
        .onConflictDoUpdate({
          target: [resourceVersions.organizationId, resourceVersions.kind, resourceVersions.id],
          set: { modified: sql`excluded.modified` }
        })
    )
  )
  statements.push(
    prepared(
      db,
      orm
        .update(organizations)
        .set({ revision: sql`${organizations.revision}+1` })
        .where(eq(organizations.id, organizationId))
        .returning({ revision: organizations.revision })
    )
  )

  return statements
}

export function membershipChecks(db: D1Database, actor?: Identity) {
  if (!actor) {
    return []
  }

  return [
    guard(
      db,
      sql`EXISTS(SELECT 1 FROM ${organizationMembers} m WHERE m.organization_id=${actor.organizationId} AND m.user_id=${actor.user} AND m.role=${actor.role}
 AND (m.role!='Member' OR EXISTS(SELECT 1 FROM ${workspaceGrants} g WHERE g.organization_id=m.organization_id AND g.user_id=m.user_id AND g.workspace_id=${actor.workspaceId} AND g.role=${actor.access})))`
    )
  ]
}
