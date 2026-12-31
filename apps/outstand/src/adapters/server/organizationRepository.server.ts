import { and, eq, desc, gt, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import type { Commit } from "../../application/resourceChanges"
import { tables } from "../../db/collections.ts"
import {
  activity as log,
  promotions,
  organizations,
  organizationProjection,
  resourceVersions as versions,
  posts,
  reportSnapshots
} from "../../db/schema.ts"
import { advertising } from "../../domain/advertising.ts"
import { freezeReport } from "../../domain/clientCopy.ts"
import type { Identity } from "../../domain/identity"
import { emptyOrganization, collections, organizationSchema, type Organization } from "../../domain/model.ts"
import { paidMetrics } from "../../domain/paidMetrics.ts"
import { reviewStatements } from "./decisionStore.server.ts"
import { scheduledJobs } from "./enqueue.server.ts"
import { enqueue } from "./outbox.server.ts"
import { prepared } from "./prepared.server.ts"
import { demoSeed } from "./seed.server.ts"
import { atomic, membershipChecks, resourceStatements } from "./transactions.server.ts"

function settings(w: Organization) {
  const { name, displayName, selected, preferences, events } = w

  return JSON.stringify({ name, displayName, selected, preferences, events })
}

function seedRows(db: D1Database, w: Organization, organizationId: string, token: string) {
  const statements: D1PreparedStatement[] = []
  const orm = drizzle(db)
  const check = sql`exists (select 1 from ${organizations} where ${organizations.id}=${organizationId} and ${organizations.writeId}=${token})`

  for (const table of collections) {
    for (const [position, record] of w[table].entries()) {
      statements.push(
        prepared(
          db,
          orm
            .insert(tables[table])
            .select(sql`select ${organizationId},${record.id},${position},${JSON.stringify(record)} where ${check}`)
        )
      )
    }
  }

  for (const client of w.workspaces) {
    const data = JSON.stringify({
      revision: 1,
      accounts: [
        { id: crypto.randomUUID(), name: client.name + " Ads", platform: "Instagram", limit: 100000, paused: false }
      ],
      campaigns: []
    })

    statements.push(
      prepared(db, orm.insert(promotions).select(sql`select ${organizationId},${client.id},1,${data} where ${check}`))
    )
  }

  for (const report of w.reports) {
    statements.push(
      prepared(
        db,
        orm
          .insert(reportSnapshots)
          .select(
            sql`select ${organizationId},${report.id},1,${JSON.stringify(freezeReport(w, report))} where ${check}`
          )
      )
    )
  }

  for (const entry of w.audit ?? []) {
    statements.push(
      prepared(
        db,
        orm
          .insert(log)
          .select(sql`select ${organizationId},${entry.id},${entry.at},${JSON.stringify(entry)} where ${check}`)
      )
    )
  }

  return statements
}

export type ReadScope = {
  selected: readonly (typeof collections)[number][]
  resource: string
  workspaceId?: string
  id?: string
  from?: string | null
  until?: string | null
}

// Signed-in views read live connections from the account directory separately.
export const workspaceScope: ReadScope = {
  resource: "",
  selected: collections.filter((name) => name !== "accounts")
}

async function loadExisting(db: D1Database, organizationId: string, workspaceId?: string, scope?: ReadScope) {
  const orm = drizzle(db)
  const { resource, id, selected = collections, from, until } = scope ?? {}

  const [meta, activity, books, ...items] = await orm.batch([
    orm
      .select({ revision: organizationProjection.revision, settings: organizationProjection.settings })
      .from(organizationProjection)
      .where(eq(organizationProjection.organizationId, organizationId)),
    orm
      .select({ data: log.data })
      .from(log)
      .where(
        and(
          eq(log.organizationId, organizationId),
          workspaceId ? sql`json_extract(data,'$.workspaceId')=${workspaceId}` : undefined
        )
      )
      .orderBy(desc(log.at), sql`rowid DESC`)
      .limit(resource ? 0 : 500),
    orm
      .select({ data: promotions.data, workspaceId: promotions.workspaceId })
      .from(promotions)
      .where(
        and(
          eq(promotions.organizationId, organizationId),
          workspaceId ? eq(promotions.workspaceId, workspaceId) : undefined
        )
      )
      .limit(selected.includes("metrics") && selected.includes("posts") ? -1 : 0),
    ...selected.map((name) => {
      const table = tables[name]

      return orm
        .select({ data: table.data })
        .from(table)
        .where(
          and(
            eq(table.organizationId, organizationId),
            name === "posts" && resource === "posts" && id ? eq(table.id, id) : undefined,
            name === "posts" && resource === "posts" && from && until
              ? sql`json_extract(data,'$.date')>=${from} AND json_extract(data,'$.date')<${until}`
              : undefined,
            workspaceId ? eq("workspaceId" in table ? table.workspaceId : table.id, workspaceId) : undefined
          )
        )
        .orderBy(table.position)
    })
  ])

  const head = meta[0]

  if (!head) {
    return null
  }

  const document = JSON.parse(String(head.settings))

  if (activity.length) {
    document.audit = activity.map((row) => JSON.parse(row.data))
  }

  for (const table of collections) {
    document[table] = []
  }

  for (const [i, table] of selected.entries()) {
    document[table] = items[i].map((row) => JSON.parse(String(row.data)))
  }

  const data = organizationSchema.parse(document)
  const now = Date.now()
  const paid = books.flatMap((row) => paidMetrics(data, row.workspaceId, advertising.parse(JSON.parse(row.data)), now))

  if (paid.length) {
    data.paidMetrics = paid
  }

  return { revision: Number(head.revision), document: data }
}

export function organizationRepository(db: D1Database, organizationId: string, actor?: Identity, scope?: ReadScope) {
  async function open(displayName: string, demo: boolean) {
    const workspaceId = actor?.role === "Member" ? actor.workspaceId : scope?.workspaceId
    const existing = await loadExisting(db, organizationId, workspaceId, scope)

    if (existing) {
      return existing
    }

    const initial = demo ? demoSeed(organizationId.startsWith("agency:")) : emptyOrganization(displayName)
    const token = crypto.randomUUID()
    await db.batch([
      prepared(
        db,
        drizzle(db)
          .insert(organizations)
          .values({ id: organizationId, revision: 0, writeId: token, settings: settings(initial) })
          .onConflictDoNothing()
      ),
      ...seedRows(db, initial, organizationId, token)
    ])

    const stored = await loadExisting(db, organizationId, workspaceId, scope)

    if (!stored) {
      throw new Error("Workspace unavailable")
    }

    return stored
  }

  async function commit(batch: Commit) {
    const statements = [...membershipChecks(db, actor), ...resourceStatements(db, organizationId, batch)]

    const result = await atomic(db, [
      ...statements,
      ...(await reviewStatements(db, organizationId, batch)),
      ...(batch.replies ?? []).map((item) =>
        enqueue(db, organizationId, "inbox.reply", { ...item, actor: actor?.user ?? "" }, item.id)
      ),
      ...(batch.reminders ?? []).map((item) => enqueue(db, organizationId, "reminder", item)),
      ...(await scheduledJobs(db, organizationId, batch, actor))
    ])

    return result?.[statements.length - 1].results[0]?.revision ?? null
  }

  async function postsChanged(workspaceId: string, ids: string[], since: number) {
    const row = await drizzle(db)
      .select({ id: versions.id })
      .from(versions)
      .innerJoin(posts, and(eq(posts.organizationId, versions.organizationId), eq(posts.id, versions.id)))
      .where(
        and(
          eq(versions.organizationId, organizationId),
          eq(versions.kind, "posts"),
          gt(versions.modified, since),
          eq(posts.workspaceId, workspaceId),
          sql`${versions.id} in (select value from json_each(${JSON.stringify(ids)}))`
        )
      )
      .limit(1)
      .get()

    return !!row
  }

  return { open, commit, postsChanged }
}
