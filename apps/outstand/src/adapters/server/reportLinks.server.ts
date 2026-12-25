import { and, eq, isNull, gt, desc, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { workspaceGrants } from "../../db/schema.ts"
import {
  reportLinks as links,
  organizationMembers as members,
  user as users,
  resourceVersions,
  reports
} from "../../db/schema.ts"
import { clientCopy, clientCopySchema, type LinkState } from "../../domain/clientCopy.ts"
import type { Organization } from "../../domain/model"
import type { Bindings } from "./auth.server"
import { conflict, forbidden, problem, reply } from "./http.server.ts"
import { prepared } from "./prepared.server.ts"
import { privateLink } from "./privateLink.server.ts"
import { previewHistory } from "./reportMail.server.ts"
import { expireReportLinks } from "./transactions.server.ts"

const { link, verify } = privateLink("report")
const accessDays = 30

const command = z.object({
  report: z.string().min(1).max(150),
  action: z.enum(["status", "create", "revoke"]),
  recipient: z.email().max(250).toLowerCase().nullable(),
  revision: z.number().int().nonnegative()
})

export async function reportLinks(
  request: Request,
  env: Bindings,
  organizationId: string,
  visible: Organization,
  revision: number
) {
  const result = command.safeParse(await request.json().catch(() => null))

  if (!result.success) {
    return problem("Choose a report.")
  }

  const { report, action, recipient } = result.data
  const row = visible.reports.find((r) => r.id === report)

  if (!row) {
    return forbidden()
  }

  if (action !== "status" && result.data.revision > revision) {
    return conflict()
  }

  const db = env.DB
  const now = Date.now()

  if (action === "create") {
    const reviewer = recipient
      ? await drizzle(db)
          .select({ id: users.id })
          .from(members)
          .innerJoin(users, eq(users.id, members.userId))
          .where(
            and(
              eq(members.organizationId, organizationId),
              eq(members.role, "Member"),
              eq(users.email, recipient),
              sql`exists(select 1 from ${workspaceGrants} g where g.organization_id=${members.organizationId} AND g.user_id=${members.userId} AND g.workspace_id=${row.workspaceId} and g.role='Reviewer')`
            )
          )
          .get()
      : undefined

    const viewer = reviewer?.id ?? null

    if (recipient && !viewer) {
      return problem("Choose a reviewer who has accepted an invitation for this client.", 422)
    }

    const content = JSON.stringify({ viewer, recipient, copy: clientCopy(visible, row) })

    if (content.length > 400000) {
      return problem("Shorten this report before creating a link.")
    }

    const [, insert] = await db.batch([
      expireReportLinks(db, organizationId, report, now),
      prepared(
        db,
        sql`INSERT INTO ${links}(id,organization_id,report,workspace_id,content,created,expires)
SELECT ${crypto.randomUUID()},${organizationId},${report},${row.workspaceId},${content},${now},${now + accessDays * 86400000}
WHERE NOT EXISTS(SELECT 1 FROM ${resourceVersions} WHERE organization_id=${organizationId} AND modified>${result.data.revision} AND
 ((kind='reports' AND id=${report}) OR (kind='preferences' AND substr(id,-length(${report})-1)='-'||${report}))) ON CONFLICT DO NOTHING`
      )
    ])

    if (!insert.meta.changes) {
      return conflict()
    }
  }

  const orm = drizzle(db)

  const selected = and(
    eq(links.organizationId, organizationId),
    eq(links.report, report),
    eq(links.workspaceId, row.workspaceId)
  )

  if (action === "revoke") {
    await orm
      .update(links)
      .set({ revoked: now })
      .where(and(selected, isNull(links.revoked), gt(links.expires, now)))
  }

  const entries = await orm
    .select({
      id: links.id,
      created: links.created,
      expires: links.expires,
      opened: links.opened,
      revoked: links.revoked,
      recipient: sql<string | null>`json_extract(${links.content},'$.recipient')`
    })
    .from(links)
    .where(selected)
    .orderBy(desc(links.created))
    .limit(25)

  const state: LinkState = { history: await previewHistory(db, organizationId, row.workspaceId, report) }

  for (const item of entries) {
    state.history.push({ action: "Link created", time: item.created })

    if (item.opened) {
      state.history.push({ action: "First opened", time: item.opened })
    }

    if (item.revoked && item.revoked < item.expires) {
      state.history.push({ action: "Access revoked", time: item.revoked })
    } else if (item.expires <= now) {
      state.history.push({ action: "Link expired", time: item.expires })
    } else {
      state.url = await link(new URL(request.url).origin, env.BETTER_AUTH_SECRET, item.id)
      state.expires = item.expires
      state.restrictedTo = item.recipient ?? undefined
    }
  }

  for (const r of visible.reports) {
    if (r.preparedAt && r.workspaceId === row.workspaceId && (r.sourceReport === row.id || r.id === row.id)) {
      state.history.push({ action: "Prepared " + r.period + " draft", time: Date.parse(r.preparedAt) })
    }
  }

  state.history.sort((a, b) => b.time - a.time)

  return reply(state)
}

export async function readReport(request: Request, env: Bindings, user?: string) {
  const token = z.object({ token: z.string().length(101) }).safeParse(await request.json().catch(() => null))
  const id = token.success && (await verify(token.data.token, env.BETTER_AUTH_SECRET))
  const now = Date.now()
  const unavailable = () => problem("This link is invalid, expired or revoked. Ask your agency for a new link.", 404)

  if (!id) {
    return unavailable()
  }

  const entry = await drizzle(env.DB)
    .select({ viewer: sql<string | null>`json_extract(${links.content},'$.viewer')` })
    .from(links)
    .where(and(eq(links.id, id), isNull(links.revoked), gt(links.expires, now)))
    .get()

  if (!entry) {
    return unavailable()
  }

  if (entry.viewer && entry.viewer !== user) {
    return problem("Sign in with the invited reviewer account.", user ? 403 : 401)
  }

  // Require the current workspace grant in the same statement that records access.
  const row = await drizzle(env.DB)
    .update(links)
    .set({ opened: sql`COALESCE(${links.opened},${now})` })
    .where(
      and(
        eq(links.id, id),
        isNull(links.revoked),
        gt(links.expires, now),
        sql`EXISTS (SELECT 1 FROM ${reports} r WHERE r.organization_id=${links.organizationId} AND r.id=${links.report} AND r.workspace_id=${links.workspaceId})`,
        sql`(json_type(${links.content},'$.viewer')='null' OR EXISTS (
 SELECT 1 FROM ${members} m, ${workspaceGrants} g
 WHERE m.organization_id=${links.organizationId} AND m.role='Member'
 AND m.user_id=${user ?? ""} AND m.user_id=json_extract(${links.content},'$.viewer')
 AND g.organization_id=m.organization_id AND g.user_id=m.user_id AND g.workspace_id=${links.workspaceId} AND g.role='Reviewer'))`
      )
    )
    .returning({ snapshot: sql<string>`json_extract(content,'$.copy')` })
    .get()

  return row ? reply(clientCopySchema.parse(JSON.parse(row.snapshot))) : unavailable()
}
