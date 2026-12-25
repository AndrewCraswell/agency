import { and, eq, isNull, gt, sql, lt, isNotNull } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { hash } from "../../application/deliveryPolicy.ts"
import {
  guestReviews as guests,
  mailbox,
  activity,
  workspaces,
  organizationProjection,
  resourceVersions
} from "../../db/schema.ts"
import { eligible, project } from "../../domain/access.ts"
import { pendingFor, channelVersion } from "../../domain/approval.ts"
import { type Identity } from "../../domain/identity.ts"
import type { Organization, Post } from "../../domain/model"
import { scopeKey } from "../scope.ts"
import type { Bindings } from "./auth.server"
import { conflict, forbidden, problem, reply } from "./http.server.ts"
import { media } from "./media.server.ts"
import { organizationRepository } from "./organizationRepository.server.ts"
import { prepared } from "./prepared.server.ts"
import { privateLink } from "./privateLink.server.ts"
import { review } from "./reviewController.server.ts"

const links = privateLink("guest")

const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), workspaceId: z.string() }),
  z.object({
    action: z.literal("invite"),
    workspaceId: z.string(),
    email: z.email().max(254).toLowerCase(),
    posts: z.array(z.string()).min(1).max(100),
    simulateFailure: z.boolean().optional(),
    revision: z.number().int()
  }),
  z.object({ action: z.literal("revoke"), workspaceId: z.string(), id: z.uuid() }),
  z.object({ action: z.literal("renew"), workspaceId: z.string(), id: z.uuid() })
])

const scopeSchema = z.array(
  z.object({
    id: z.string(),
    revision: z.number(),
    round: z.string().optional(),
    channels: z.array(z.string()),
    version: z.string()
  })
)

async function currentGrant(p: Post, grant: z.infer<typeof scopeSchema>[number]) {
  if (
    p.reviewMembersOnly ||
    p.revision !== grant.revision ||
    p.reviewRound !== grant.round ||
    grant.channels.some((c) => !p.channels.includes(c) || (p.reviewScope && !p.reviewScope.includes(c)))
  ) {
    return false
  }

  return grant.version === (await hash(JSON.stringify(grant.channels.map((c) => channelVersion(p, c)))))
}

function newCode() {
  const bytes = crypto.getRandomValues(new Uint32Array(1))

  return String(bytes[0] % 1000000).padStart(6, "0")
}

export async function manageGuests(
  req: Request,
  env: Bindings,
  organizationId: string,
  w: Organization,
  revision: number
) {
  const parsed = command.safeParse(await req.json().catch(() => null))

  if (!parsed.success) {
    return problem("Check the recipient and selected posts.")
  }

  const input = parsed.data
  const workspaceId = input.workspaceId

  if (!w.workspaces.some((c) => c.id === workspaceId)) {
    return forbidden()
  }

  const db = env.DB,
    now = Date.now()

  const origin = new URL(req.url).origin

  const orm = drizzle(db)

  const active = and(
    eq(guests.organizationId, organizationId),
    eq(guests.workspaceId, workspaceId),
    isNull(guests.revoked)
  )

  if (input.action === "list") {
    const rows = await orm
      .select({
        id: guests.id,
        email: guests.email,
        scope: guests.scope,
        expires: guests.expires,
        codeHash: guests.codeHash,
        codeExpires: guests.codeExpires,
        attempts: guests.attempts,
        verified: guests.verified
      })
      .from(guests)
      .where(and(active, gt(guests.expires, now)))
      .orderBy(sql`rowid DESC`)

    return reply({
      links: await Promise.all(
        rows.map(async (row) => ({
          id: row.id,
          email: row.email,
          expires: row.expires,
          verified: !!row.verified,
          codeExpired: !!row.codeHash && (row.attempts >= 5 || row.codeExpires <= now),
          deliveryFailed: !row.codeHash && !row.verified,
          count: scopeSchema.parse(JSON.parse(row.scope)).length,
          url: await links.link(origin, env.BETTER_AUTH_SECRET, row.id)
        }))
      )
    })
  }

  const urlFor = (id: string) => links.link(origin, env.BETTER_AUTH_SECRET, id)

  async function saveAction(
    statement: D1PreparedStatement,
    detail: string,
    delivery?: { id: string; code: string; url: string }
  ) {
    const entry = {
      id: crypto.randomUUID(),
      at: new Date(now).toISOString(),
      workspaceId,
      actor: w.displayName.slice(0, 250),
      action: "Approvals",
      detail,
      target: "06.07"
    }

    const mail: D1PreparedStatement[] = []

    if (delivery) {
      const { id, code, url } = delivery
      const recipient = sql`SELECT email FROM ${guests} WHERE organization_id=${organizationId} AND workspace_id=${workspaceId} AND id=${id} AND revoked IS NULL AND expires>${now}`
      const recipientExists = sql`EXISTS(${recipient})`
      mail.push(
        prepared(
          db,
          orm
            .delete(mailbox)
            .where(and(eq(mailbox.organizationId, organizationId), eq(mailbox.id, "code-" + id), recipientExists))
        ),
        prepared(
          db,
          sql`INSERT INTO ${mailbox} (organization_id,id,workspace_id,recipient,subject,content,topic,created,expires)
          SELECT ${organizationId},${"code-" + id},${workspaceId},(${recipient}),${"Your review code"},${code},'verification',${now},${now + 600000} WHERE ${recipientExists}`
        ),
        prepared(
          db,
          sql`INSERT INTO ${mailbox} (organization_id,id,workspace_id,recipient,subject,content,topic,created,expires)
          SELECT ${organizationId},${"review-" + id},${workspaceId},email,${"Review posts for " + w.workspaces.find((item) => item.id === workspaceId)?.name},${url},'review',${now},expires FROM ${guests}
          WHERE organization_id=${organizationId} AND workspace_id=${workspaceId} AND id=${id} AND revoked IS NULL AND expires>${now} ON CONFLICT DO NOTHING`
        )
      )
    } else if (input.action === "revoke") {
      mail.push(
        prepared(
          db,
          orm
            .delete(mailbox)
            .where(
              and(
                eq(mailbox.organizationId, organizationId),
                eq(mailbox.workspaceId, workspaceId),
                sql`${mailbox.id} IN (${"code-" + input.id},${"review-" + input.id})`
              )
            )
        )
      )
    }

    const [result] = await db.batch([
      statement,
      prepared(
        db,
        orm
          .insert(activity)
          .select(sql`select ${organizationId},${entry.id},${entry.at},${JSON.stringify(entry)} where changes()=1`)
      ),
      ...mail
    ])

    return result
  }

  if (input.action === "revoke") {
    const result = await saveAction(
      prepared(
        db,
        orm
          .update(guests)
          .set({ revoked: now, session: null, codeHash: null })
          .where(and(active, eq(guests.id, input.id)))
      ),
      "revoked a guest review link"
    )

    return result.meta.changes ? reply({ revoked: true }) : forbidden()
  }

  const code = newCode()
  const id = input.action === "renew" ? input.id : crypto.randomUUID()
  const digest = await hash(env.BETTER_AUTH_SECRET + id + code)
  const expires = now + 600000
  const delivery = { id, code, url: await urlFor(id) }

  if (input.action === "renew") {
    const invitation = await orm
      .select({ email: guests.email, scope: guests.scope, codeHash: guests.codeHash, verified: guests.verified })
      .from(guests)
      .where(and(active, eq(guests.id, id), gt(guests.expires, now)))
      .get()

    if (!invitation) {
      return forbidden()
    }

    const grants = scopeSchema.parse(JSON.parse(invitation.scope))

    const current = w.posts.filter(
      (p) =>
        p.workspaceId === workspaceId &&
        p.status === "Approved" &&
        (p.reviewEmails?.includes(invitation.email) ?? eligible(w, workspaceId, invitation.email))
    )

    const matches = await Promise.all(
      grants.map((grant) => {
        const p = current.find((post) => post.id === grant.id)

        return p ? currentGrant(p, grant) : Promise.resolve(false)
      })
    )

    if (!matches.some(Boolean)) {
      return problem("These versions are no longer available. Create a new review link.")
    }

    const result = await saveAction(
      prepared(
        db,
        orm
          .update(guests)
          .set({ codeHash: digest, codeExpires: expires, attempts: 0, session: null, verified: null })
          .where(and(active, eq(guests.id, id), gt(guests.expires, now)))
      ),
      !invitation.codeHash && !invitation.verified
        ? "retried a guest invitation in the test inbox"
        : "issued a new guest review code",
      delivery
    )

    if (!result.meta.changes) {
      return forbidden()
    }
  } else {
    if (input.revision > revision) {
      return conflict()
    }

    const selected = w.posts.filter((p) => p.workspaceId === workspaceId && input.posts.includes(p.id))

    if (selected.some((p) => p.reviewMembersOnly)) {
      return problem("Only workspace members can review these posts.")
    }

    if (selected.some((p) => !(p.reviewEmails?.includes(input.email) ?? eligible(w, workspaceId, input.email)))) {
      return problem("Choose a reviewer listed for these posts.")
    }

    const scope = await Promise.all(
      selected
        .filter((p) => p.status === "Approved")
        .map(async (p) => {
          const channels = pendingFor(p, input.email)
          const version = await hash(JSON.stringify(channels.map((c) => channelVersion(p, c))))

          return { id: p.id, revision: p.revision, round: p.reviewRound, channels, version }
        })
    )

    if (scope.length !== input.posts.length || scope.some((p) => !p.channels.length)) {
      return problem("Choose posts still waiting for this reviewer.")
    }

    const days = Number.parseInt(w.preferences[workspaceId + "Review links expire after"] ?? "14", 10)
    const until = now + ([7, 14, 30].includes(days) ? days : 14) * 86400000

    const result = await saveAction(
      prepared(
        db,
        sql`INSERT INTO ${guests} (id,organization_id,workspace_id,email,scope,expires,code_hash,code_expires)
SELECT ${id},${organizationId},${workspaceId},${input.email},${JSON.stringify(scope)},${until},${input.simulateFailure ? null : digest},${expires}
WHERE NOT EXISTS(SELECT 1 FROM ${resourceVersions} WHERE organization_id=${organizationId} AND modified>${input.revision} AND kind='posts' AND id IN (SELECT value FROM json_each(${JSON.stringify(input.posts)})))`
      ),
      input.simulateFailure ? "couldn’t deliver a guest invitation to the test inbox" : "created a guest review link",
      input.simulateFailure ? undefined : delivery
    )

    if (!result.meta.changes) {
      return conflict()
    }

    if (input.simulateFailure) {
      return reply({ deliveryFailed: true })
    }
  }

  return reply({ url: delivery.url })
}

const verifyInput = z.object({
  token: z.string().max(150),
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional()
})

const unavailable = () => problem("This review is no longer available. Ask the organization for a new link.", 410)

function sessionCookie(value: string) {
  return "outstand_guest=" + value + "; Path=/api/guest; HttpOnly; SameSite=Strict; Max-Age=" + (value ? 28800 : 0)
}

function guestToken(request: Request) {
  return request.headers.get("Cookie")?.match(/(?:^|;\s*)outstand_guest=([a-f0-9-]{36})(?:;|$)/)?.[1]
}

async function verifyGuest(req: Request, env: Bindings) {
  const parsed = verifyInput.safeParse(await req.json().catch(() => null))

  if (!parsed.success) {
    return unavailable()
  }

  const { token, code } = parsed.data
  const id = await links.verify(token, env.BETTER_AUTH_SECRET)

  if (!id) {
    return unavailable()
  }

  const db = env.DB
  const now = Date.now()

  const orm = drizzle(db)

  const active = and(
    eq(guests.id, id),
    isNull(guests.revoked),
    gt(guests.expires, now),
    sql`(${guests.codeHash} IS NOT NULL OR ${guests.verified} IS NOT NULL)`
  )

  if (!code) {
    const row = await orm
      .select({
        mark: sql<string>`json_extract(${workspaces.data},'$.mark')`,
        workspaceName: sql<string>`json_extract(${workspaces.data},'$.name')`,
        organizationName: sql<string>`json_extract(${organizationProjection.settings},'$.name')`,
        count: sql<number>`json_array_length(${guests.scope})`,
        session: guests.session,
        verified: guests.verified,
        attempts: guests.attempts,
        codeExpires: guests.codeExpires,
        expires: guests.expires
      })
      .from(guests)
      .innerJoin(
        workspaces,
        and(eq(workspaces.organizationId, guests.organizationId), eq(workspaces.id, guests.workspaceId))
      )
      .innerJoin(organizationProjection, eq(organizationProjection.organizationId, guests.organizationId))
      .where(active)
      .get()

    if (!row) {
      return unavailable()
    }

    const { session, verified, attempts, codeExpires, ...details } = row
    const current = guestToken(req)
    const resume = !!(verified && verified > now - 28800000 && current && session === (await hash(current)))

    return reply({
      ...details,
      resume,
      codeExpires: verified || attempts >= 5 ? 0 : Math.min(codeExpires, details.expires)
    })
  }

  const session = crypto.randomUUID()
  const digest = await hash(env.BETTER_AUTH_SECRET + id + code)

  const matches = eq(guests.codeHash, digest)

  const result = await orm
    .update(guests)
    .set({
      attempts: sql`${guests.attempts}+1`,
      session: sql`case when ${matches} then ${await hash(session)} end`,
      verified: sql`case when ${matches} then ${now} end`,
      codeHash: sql`case when ${matches} then null else ${guests.codeHash} end`
    })
    .where(and(active, gt(guests.codeExpires, now), lt(guests.attempts, 5), isNotNull(guests.codeHash)))
    .returning({ verified: guests.verified })
    .get()

  if (!result?.verified) {
    return problem("Check the code or ask the organization for a new one.", 403)
  }

  return Response.json(
    { verified: true },
    { headers: { "Set-Cookie": sessionCookie(session), "Cache-Control": "private, no-store" } }
  )
}

export async function guestApi(req: Request, env: Bindings) {
  const path = new URL(req.url).pathname

  if (path === "/api/guest/verify" && req.method === "POST") {
    return verifyGuest(req, env)
  }

  const token = guestToken(req)

  if (!token) {
    return unavailable()
  }

  const session = await hash(token)
  const db = env.DB

  if (path === "/api/guest/exit" && req.method === "POST") {
    await drizzle(db).update(guests).set({ session: null }).where(eq(guests.session, session))

    return new Response(null, { status: 204, headers: { "Set-Cookie": sessionCookie("") } })
  }

  const now = Date.now()

  const row = await drizzle(db)
    .select({
      id: guests.id,
      organizationId: guests.organizationId,
      workspaceId: guests.workspaceId,
      email: guests.email,
      expires: guests.expires,
      scope: guests.scope
    })
    .from(guests)
    .where(
      and(
        eq(guests.session, session),
        isNull(guests.revoked),
        gt(guests.expires, now),
        gt(guests.verified, now - 28800000)
      )
    )
    .get()

  if (!row) {
    return unavailable()
  }

  const a: Identity = {
    role: "Member",
    access: "Reviewer",
    organizationId: row.organizationId,
    workspaceId: row.workspaceId,
    user: row.id,
    name: "Guest"
  }

  const scope = scopeSchema.parse(JSON.parse(row.scope))
  const name = row.email.split("@")[0].replaceAll(".", " ").slice(0, 150)
  const repository = organizationRepository(db, row.organizationId)
  const state = await repository.open("", false)

  const grants = new Map(scope.map((grant) => [grant.id, grant]))

  await Promise.all(
    state.document.posts
      .filter((p) => grants.has(p.id))
      .map(async (p) => {
        const grant = grants.get(p.id)

        if (!grant) {
          return
        }

        if (!(await currentGrant(p, grant))) {
          grants.delete(p.id)
        }
      })
  )

  const visible = (w: Organization) => {
    const posts = w.posts.flatMap((p) => {
      const grant = grants.get(p.id)

      if (!grant || p.workspaceId !== row.workspaceId) {
        return []
      }

      const allowed = (c: string) => grant.channels.includes(c)

      return [{ ...p, channels: p.channels.filter(allowed), clientReview: p.clientReview?.filter(allowed) }]
    })

    const doc = project({ ...w, posts }, a, name, row.email, "guest")

    for (const m of doc.media) {
      m.src = m.src.replace("/api/media/", "/api/guest/media/")
    }

    for (const p of doc.posts) {
      if (p.variants.videoSrc) {
        p.variants.videoSrc = p.variants.videoSrc.replace("/api/media/", "/api/guest/media/")
      }
    }

    return doc
  }

  if (path === "/api/guest/review-decisions" && req.method === "POST") {
    if (scopeKey(a) !== req.headers.get("X-Outstand-Scope")) {
      return forbidden()
    }

    return review(req, repository, state, a, name, row.email, { project: visible, session })
  }

  if (req.method !== "GET") {
    return forbidden()
  }

  const document = visible(state.document)

  if (path.startsWith("/api/guest/media/") && document.media.some((m) => m.src === path)) {
    const url = new URL(req.url)
    url.pathname = path.replace("/api/guest/media/", "/api/media/")

    return media(new Request(url, req), db, row.organizationId, new Headers(), row.workspaceId)
  }

  if (path !== "/api/guest/workspace") {
    return forbidden()
  }

  return reply({
    document,
    revision: state.revision,
    guestExpires: row.expires,
    session: a,
    choices: [],
    demo: false,
    preview: false,
    email: row.email,
    connected: false
  })
}
