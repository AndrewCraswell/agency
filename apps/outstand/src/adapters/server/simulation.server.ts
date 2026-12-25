import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { channelLinks, connectionPortals, simulatedChannels as channels, providerAccounts } from "../../db/schema.ts"
import { platformName, invitePlatforms } from "../../domain/connections.ts"
import type { Bindings } from "./auth.server"
import { prepared } from "./prepared.server.ts"
import { atomic, guard } from "./transactions.server.ts"

export function sandbox({ DB, BETTER_AUTH_SECRET }: Bindings): Bindings {
  return {
    DB,
    BETTER_AUTH_SECRET,
    simulation: true,
    ZERNIO_API_KEY: "simulation",
    FIRECRAWL_API_KEY: "simulation",
    MAIL_FROM: "Outstand <preview@simulation.invalid>",
    RESEND_API_KEY: "simulation"
  }
}

export const simulatedStep = z.object({ id: z.uuid(), platform: invitePlatforms, accountId: z.string().optional() })
export const steps = z.array(simulatedStep)

function invite(profileId: string, step: z.infer<typeof simulatedStep>, expires: number) {
  return {
    ...step,
    profileId,
    status: step.accountId ? "used" : "pending",
    inviteUrl: "https://simulation.invalid/connect/" + step.id,
    expiresAt: new Date(expires).toISOString()
  }
}

function provision(db: D1Database, profile: string, platform: string, id: string) {
  const name = "Local " + platformName(platform)

  return prepared(
    db,
    drizzle(db)
      .insert(channels)
      .values({ id, profile, platform, label: platformName(platform), state: "connected", name })
      .onConflictDoUpdate({ target: [channels.profile, channels.platform], set: { state: "connected" } })
  )
}

export async function authorize(db: D1Database, request: Request) {
  const parsed = z.strictObject({ step: z.uuid() }).safeParse(await request.json().catch(() => null))

  if (!parsed.success) {
    return new Response(null, { status: 400 })
  }

  const step = parsed.data.step
  const orm = drizzle(db)

  const row = await orm
    .select({ portal: connectionPortals.id, profile: channelLinks.profile, steps: connectionPortals.steps })
    .from(connectionPortals)
    .innerJoin(
      channelLinks,
      and(
        eq(channelLinks.organizationId, connectionPortals.organizationId),
        eq(channelLinks.workspaceId, connectionPortals.workspaceId)
      )
    )
    .where(
      sql`revoked is null and expires>${Date.now()} and exists(select 1 from json_each(steps) s where json_extract(s.value,'$.id')=${step})`
    )
    .get()

  if (!row) {
    return new Response(null, { status: 410 })
  }

  const list = steps.parse(JSON.parse(row.steps))
  const index = list.findIndex((s) => s.id === step)
  const item = list[index]

  if (!item || item.accountId) {
    return new Response(null, { status: 409 })
  }

  const { profile } = row

  const result = await atomic(db, [
    provision(db, profile, item.platform, crypto.randomUUID()),
    prepared(
      db,
      sql`UPDATE ${connectionPortals} SET steps=json_set(steps,${"$[" + index + "].accountId"},(SELECT id FROM ${channels} WHERE profile=${profile} AND platform=${item.platform})) WHERE id=${row.portal} AND steps=${row.steps} AND expires>${Date.now()} AND revoked IS NULL`
    ),
    guard(db, sql`changes()=1`),
    syncChannels(db, profile)
  ])

  return new Response(null, { status: result ? 204 : 409 })
}

export function syncChannels(db: D1Database, profile: string) {
  return prepared(
    db,
    sql`insert into ${providerAccounts}(organization_id,workspace_id,id,data)
 select l.organization_id,l.workspace_id,c.id,json_object('id',c.id,'workspaceId',l.workspace_id,'name',c.name,'platform',c.label,'inbox',case when c.label in ('Instagram','Facebook') then 'Replies and DMs' when c.label in ('Google Business','LinkedIn','Threads','YouTube') then 'Comments' else 'Not available' end,'state',case c.state when 'connected' then 'Connected' when 'parked' then 'Parked' else 'Reconnect' end)
 from ${channels} c join ${channelLinks} l on l.profile=c.profile where c.profile=${profile}
 on conflict(organization_id,workspace_id,id) do update set data=excluded.data`
  )
}

const bodySchema = z.object({
  platform: z.string().optional(),
  profileId: z.string().optional(),
  accountIds: z.array(z.string()).optional(),
  externalId: z.string().optional()
})

export function simulatedBlog(accountId: string) {
  return { accountId, id: "local-" + accountId, title: "Local journal" }
}

export function providerTransport(env: Bindings, send: typeof fetch): typeof fetch {
  if (!env.simulation) {
    return send
  }

  const db = env.DB
  const orm = drizzle(db)

  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const [, , resource, id] = url.pathname.split("/")
    const body = bodySchema.parse(init?.body ? JSON.parse(z.string().parse(init.body)) : {})
    const profileId = body.profileId ?? url.searchParams.get("profileId") ?? ""
    const method = init?.method
    const page = (data: unknown[]) => Response.json({ data, pagination: { hasMore: false } })
    const missing = () => new Response(null, { status: 404 })

    if (resource === "profiles" && body.externalId) {
      return Response.json({ id: body.externalId })
    }

    if (resource === "jobs") {
      return Response.json({ id, status: "succeeded" })
    }

    if (resource === "blogs") {
      const account = url.searchParams.get("accountId")

      return page(account ? [simulatedBlog(account)] : [])
    }

    if (resource === "accounts" && url.pathname.endsWith("/places")) {
      const name = url.searchParams.get("query")?.trim() ?? ""

      return Response.json({
        data: name ? [{ id: "local-" + encodeURIComponent(name), name, address: "Test location for TikTok" }] : []
      })
    }

    if (resource === "connections" && id === "invites") {
      if (method === "DELETE") {
        return new Response(null, { status: 204 })
      }

      if (method === "POST") {
        return Response.json(
          invite(
            profileId,
            { id: crypto.randomUUID(), platform: invitePlatforms.parse(body.platform) },
            Date.now() + 7 * 86400000
          )
        )
      }

      const rows = await orm
        .select({ steps: connectionPortals.steps, expires: connectionPortals.expires })
        .from(connectionPortals)
        .innerJoin(
          channelLinks,
          and(
            eq(channelLinks.organizationId, connectionPortals.organizationId),
            eq(channelLinks.workspaceId, connectionPortals.workspaceId)
          )
        )
        .where(eq(channelLinks.profile, profileId))

      return page(rows.flatMap((r) => steps.parse(JSON.parse(r.steps)).map((s) => invite(profileId, s, r.expires))))
    }

    if (resource === "connections" && !id && body.platform && profileId) {
      await db.batch([provision(db, profileId, body.platform, crypto.randomUUID()), syncChannels(db, profileId)])

      const row = await orm
        .select()
        .from(channels)
        .where(and(eq(channels.profile, profileId), eq(channels.platform, body.platform)))
        .get()

      return Response.json({ id: row?.id, profileId, platform: body.platform, status: "connected" })
    }

    if (resource === "accounts" && (id === "park" || id === "unpark")) {
      const accountId = body.accountIds?.[0] ?? ""
      const result = id === "park" ? "parked" : "unparked"
      await orm
        .update(channels)
        .set({ state: id === "park" ? "parked" : "connected" })
        .where(eq(channels.id, accountId))

      return Response.json({ results: [{ accountId, result }] })
    }

    const records = await orm
      .select()
      .from(channels)
      .where(id ? eq(channels.id, id) : eq(channels.profile, profileId))

    if (resource === "accounts" && !id) {
      return page(
        records.map((c) => ({
          ...c,
          profileId: c.profile,
          displayName: c.name,
          status: c.state,
          isActive: c.state === "connected",
          needsReconnection: c.state === "disconnected"
        }))
      )
    }

    const c = records[0]

    if (!c) {
      return missing()
    }

    if (method === "DELETE") {
      await orm.delete(channels).where(eq(channels.id, c.id))

      return Response.json({ id: c.id, status: "succeeded" })
    }

    const connected = c.state === "connected"

    return Response.json({
      id: c.id,
      profileId: c.profile,
      platform: c.platform,
      status: c.state,
      needsReconnect: !connected,
      isActive: connected,
      needsReconnection: c.state === "disconnected",
      canPost: connected,
      canFetchAnalytics: connected,
      tokenNeedsRefresh: !connected,
      issues: connected ? [] : ["Reconnect this account."]
    })
  }
}
