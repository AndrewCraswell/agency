import { and, eq, desc, sql, isNull, lte, getTableColumns } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import {
  connectionPortals as portals,
  connectionRequests as requests,
  connectionEmails as emails,
  channelLinks,
  providerAccounts,
  workspaces,
  organizationProjection
} from "../../db/schema.ts"
import {
  https,
  invitePlatforms,
  portal,
  remoteId,
  type Invitation,
  type ProviderAction
} from "../../domain/connections.ts"
import type { Bindings } from "./auth.server"
import { ProviderError, channelTransport } from "./channelTransport.ts"
import { forbidden, problem, reply } from "./http.server.ts"
import { prepared } from "./prepared.server.ts"
import { privateLink } from "./privateLink.server.ts"
import { providerTransport } from "./simulation.server.ts"

const providerInvite = z.object({
  id: remoteId,
  profileId: remoteId,
  platform: z.string(),
  status: z.enum(["pending", "used", "expired"]),
  inviteUrl: https,
  accountId: remoteId.nullish(),
  expiresAt: z.iso.datetime({ offset: true })
})

const references = z.array(z.object({ id: remoteId, platform: invitePlatforms })).min(1)
const expiryDays = 7

type Api = ReturnType<typeof channelTransport>

type RemoteInvite = z.infer<typeof providerInvite>

type PortalRow = { id: string; steps: string; expires: number; revoked: number | null }

type Scope = { organizationId: string; workspaceId: string; profileId: string; origin: string }

export const { link, verify } = privateLink("connection-portal")

async function invitations(api: Api, profileId: string) {
  const items = await api.list("connections/invites", providerInvite, { profileId })

  if (items.some((item) => item.profileId !== profileId)) {
    throw new ProviderError("The account doesn’t belong to this client.", 403)
  }

  return new Map(items.map((item) => [item.id, item]))
}

function resolve(row: PortalRow, available: Map<string, RemoteInvite>) {
  return references.parse(JSON.parse(row.steps)).map(({ id, platform }) => {
    const invite = available.get(id)

    if (invite && invite.platform !== platform) {
      throw new ProviderError("The platform changed.", 403)
    }

    const active = invite?.status === "pending" && Date.parse(invite.expiresAt) > Date.now()

    return {
      platform,
      connected: invite?.status === "used",
      url: active ? invite.inviteUrl : undefined,
      accountId: invite?.accountId
    }
  })
}

function portalStatus(row: PortalRow, steps: ReturnType<typeof resolve>) {
  if (row.revoked === 0) {
    return "revoking"
  }

  if (row.revoked) {
    return "revoked"
  }

  if (steps.every((s) => s.connected)) {
    return "complete"
  }

  if (row.expires <= Date.now() || steps.some((s) => !s.connected && !s.url)) {
    return "expired"
  }

  return "pending"
}

async function remove(api: Api, items: RemoteInvite[]) {
  const results = await Promise.allSettled(
    items.map((item) => api.call("connections/invites/" + item.id, z.unknown(), "DELETE"))
  )

  return results.every(
    (x) => x.status === "fulfilled" || (x.reason instanceof ProviderError && x.reason.status === 404)
  )
}

type PortalPlan = {
  organizationId: string
  workspaceId: string
  id: string
  expires: number
  created: z.infer<typeof references>
  sender: string
  replaces?: string
  details?: { message?: string; recipient?: string }
}

export function portalWrites(db: D1Database, plan: PortalPlan) {
  const { organizationId, workspaceId, id, expires, created, sender, details, replaces } = plan
  const orm = drizzle(db)

  const writes = [
    prepared(
      db,
      sql`INSERT INTO ${portals}(organization_id,workspace_id,id,steps,expires)
SELECT ${organizationId},${workspaceId},${id},${JSON.stringify(created)},${expires}
WHERE ${replaces ?? null} IS NULL OR EXISTS(SELECT id FROM ${portals} WHERE id=${replaces ?? null} AND organization_id=${organizationId} AND workspace_id=${workspaceId} AND revoked IS NULL)`
    ),
    prepared(
      db,
      orm
        .insert(requests)
        .values({ portal: id, sender, message: details?.message || null, recipient: details?.recipient ?? null })
    )
  ]

  if (replaces) {
    writes.push(
      prepared(
        db,
        orm
          .update(portals)
          .set({ revoked: Date.now() })
          .where(
            and(
              eq(portals.id, replaces),
              eq(portals.organizationId, organizationId),
              eq(portals.workspaceId, workspaceId),
              isNull(portals.revoked)
            )
          )
      )
    )
  }

  return writes
}

export function connectionPortals(env: Bindings, api: Api, scope: Scope) {
  const { organizationId, workspaceId, profileId, origin } = scope
  const { DB: db, BETTER_AUTH_SECRET: secret } = env

  const orm = drizzle(db)
  const scopeFilter = and(eq(portals.organizationId, organizationId), eq(portals.workspaceId, workspaceId))
  const portalById = (id: string) => and(scopeFilter, eq(portals.id, id))

  async function create(command: Extract<ProviderAction, { action: "invite" }>, sender: string) {
    const { platforms, details, account: accountId, replaces } = command

    if (replaces) {
      const original = await orm
        .select({ id: portals.id })
        .from(portals)
        .where(and(portalById(replaces), lte(portals.expires, Date.now()), isNull(portals.revoked)))
        .get()

      if (!original) {
        throw new ProviderError("You don’t have access to do that.", 403)
      }
    }

    const id = crypto.randomUUID()
    const created: RemoteInvite[] = []
    const inviteUrl = await link(origin, secret, id)
    const expiry = Date.now() + expiryDays * 86_400_000

    try {
      for (const platform of platforms) {
        const invite = await api.call("connections/invites", providerInvite, "POST", {
          profileId,
          platform,
          accountId,
          expiresInDays: expiryDays
        })

        if (invite.profileId !== profileId || invite.platform !== platform || invite.status !== "pending") {
          throw new ProviderError("Couldn’t verify the requested accounts.", 409)
        }

        created.push(invite)
      }

      const expires = Math.min(expiry, ...created.map((i) => Date.parse(i.expiresAt)))

      if (expires <= Date.now() || new Set(created.map((i) => i.id)).size !== platforms.length) {
        throw new ProviderError("Couldn’t create the account request.", 409)
      }

      const writes = portalWrites(db, {
        organizationId,
        workspaceId,
        id,
        expires,
        created: references.parse(created),
        sender,
        details,
        replaces
      })

      await db.batch(writes)

      return {
        ok: true,
        invite: {
          id,
          sender,
          ...details,
          inviteUrl,
          status: "pending",
          expiresAt: new Date(expires).toISOString(),
          steps: platforms.map((platform) => ({ platform, connected: false }))
        }
      } as const
    } catch (err) {
      if (!(await remove(api, created))) {
        throw new ProviderError("Couldn’t finish the request. Check pending invitations in Zernio before trying again.")
      }

      throw err
    }
  }

  async function list(): Promise<Invitation[]> {
    const results = await orm
      .select({
        ...getTableColumns(portals),
        sender: requests.sender,
        message: requests.message,
        recipient: sql<string | null>`coalesce(${emails.recipient},${requests.recipient})`,
        renewal: requests.renewal,
        accepted: emails.accepted
      })
      .from(portals)
      .leftJoin(requests, eq(requests.portal, portals.id))
      .leftJoin(emails, eq(emails.portal, portals.id))
      .where(scopeFilter)
      .orderBy(desc(portals.expires))

    if (!results.length) {
      return []
    }

    const available = await invitations(api, profileId)

    return Promise.all(
      results.map(async (row) => {
        const steps = resolve(row, available)

        const status = portalStatus(row, steps)

        return {
          id: row.id,
          sender: row.sender ?? undefined,
          message: row.message ?? undefined,
          recipient: row.recipient ?? undefined,
          sentAt: row.accepted ? new Date(row.accepted).toISOString() : undefined,
          renewalRequested: !!row.renewal,
          status,
          expiresAt: new Date(row.expires).toISOString(),
          steps: steps.map(({ platform, connected }) => ({ platform, connected })),
          inviteUrl: status === "pending" ? await link(origin, secret, row.id) : undefined
        }
      })
    )
  }

  async function revoke(id: string) {
    const row = await orm.select().from(portals).where(portalById(id)).get()

    if (!row || row.revoked) {
      throw new ProviderError("You don’t have access to do that.", 403)
    }

    // Close the portal first. A failed remote cleanup can be retried without restoring access.
    await orm
      .update(portals)
      .set({ revoked: 0 })
      .where(and(portalById(id), isNull(portals.revoked)))
    const available = await invitations(api, profileId)

    const pending = references.parse(JSON.parse(row.steps)).flatMap(({ id, platform }) => {
      const item = available.get(id)

      if (item && item.platform !== platform) {
        throw new ProviderError("The platform changed.", 403)
      }

      return item?.status === "pending" ? [item] : []
    })

    if (!(await remove(api, pending))) {
      throw new ProviderError("The portal is closed. Retry revocation to close pending sign-ins.", 502)
    }

    await orm.update(portals).set({ revoked: Date.now() }).where(portalById(id))

    return { ok: true } as const
  }

  return { create, list, revoke }
}

export async function readPortal(request: Request, env: Bindings, send: typeof fetch = fetch) {
  const url = new URL(request.url)
  const unavailable = () => problem("This link is no longer available. Ask your agency for a new one.", 410)

  if (request.method !== "POST" || request.headers.get("Origin") !== url.origin) {
    return forbidden()
  }

  const token = z
    .strictObject({ token: z.string().max(101), renew: z.boolean().optional() })
    .safeParse(await request.json().catch(() => null))

  if (!token.success || !env.ZERNIO_API_KEY) {
    return unavailable()
  }

  const id = await verify(token.data.token, env.BETTER_AUTH_SECRET)

  if (!id) {
    return unavailable()
  }

  const orm = drizzle(env.DB)

  const row = await orm
    .select({
      ...getTableColumns(portals),
      sender: requests.sender,
      message: requests.message,
      renewal: requests.renewal,
      profile: channelLinks.profile,
      name: sql<string>`json_extract(${workspaces.data},'$.name')`,
      agency: sql<string>`json_extract(${organizationProjection.settings},'$.name')`
    })
    .from(portals)
    .innerJoin(
      channelLinks,
      and(eq(channelLinks.organizationId, portals.organizationId), eq(channelLinks.workspaceId, portals.workspaceId))
    )
    .innerJoin(organizationProjection, eq(organizationProjection.organizationId, portals.organizationId))
    .innerJoin(
      workspaces,
      and(eq(workspaces.organizationId, portals.organizationId), eq(workspaces.id, portals.workspaceId))
    )
    .leftJoin(requests, eq(requests.portal, portals.id))
    .where(and(eq(portals.id, id), isNull(portals.revoked)))
    .get()

  if (!row) {
    return unavailable()
  }

  try {
    if (row.expires <= Date.now()) {
      if (token.data.renew && !row.renewal) {
        const now = Date.now()
        await orm.run(sql`INSERT INTO ${requests}(portal,renewal)
SELECT id,${now} FROM ${portals} WHERE id=${id} AND revoked IS NULL AND expires<=${now}
ON CONFLICT(portal) DO UPDATE SET renewal=excluded.renewal WHERE renewal IS NULL`)
      }

      return reply({ expired: true, requested: !!row.renewal || !!token.data.renew }, 410)
    }

    if (token.data.renew) {
      return forbidden()
    }

    const available = await invitations(channelTransport(env.ZERNIO_API_KEY, providerTransport(env, send)), row.profile)
    const steps = resolve(row, available)

    if (steps.some((s) => !s.connected && !s.url) || row.expires <= Date.now()) {
      return unavailable()
    }

    const checklist = await Promise.all(
      steps.map(async ({ platform, connected, accountId, url }) => {
        const account =
          connected && accountId
            ? await orm
                .select({ name: sql<string>`json_extract(${providerAccounts.data},'$.name')` })
                .from(providerAccounts)
                .where(
                  and(
                    eq(providerAccounts.organizationId, row.organizationId),
                    eq(providerAccounts.workspaceId, row.workspaceId),
                    eq(providerAccounts.id, accountId)
                  )
                )
                .get()
            : null

        return { platform, connected, name: account?.name, url }
      })
    )

    return reply(
      portal.parse({
        simulation: env.simulation,
        workspaceName: row.name,
        organizationName: row.agency,
        sender: row.sender ?? undefined,
        message: row.message ?? undefined,
        steps: checklist,
        expiresAt: new Date(row.expires).toISOString()
      })
    )
  } catch {
    return problem("Couldn’t refresh the accounts. Try again in a moment.", 503)
  }
}
