import { and, eq, getTableColumns, or, isNull, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { hash } from "../../application/deliveryPolicy.ts"
import {
  user as users,
  session as sessions,
  organizationMembers as members,
  organizationInvites as invites,
  organizationSessions,
  organizations,
  organizationProjection,
  workspaceGrants,
  invitationGrants,
  workspaces
} from "../../db/schema.ts"
import { membership, command, type Assignment, type Identity } from "../../domain/identity"
import { emptyOrganization } from "../../domain/model"
import { forbidden, problem, reply, conflict } from "./http.server"
import { prepared } from "./prepared.server.ts"

export type Principal = { id: string; name: string; email: string; session: string }

import { atomic, guard, membershipChecks } from "./transactions.server.ts"

type Invitation = typeof invites.$inferSelect & { grants: string }

const memberAccess = sql<string>`(SELECT json_group_object(g.workspace_id,g.role order by g.rowid) FROM ${workspaceGrants} g WHERE g.organization_id=${members}.organization_id AND g.user_id=${members}.user_id)`
const inviteAccess = sql<string>`(SELECT json_group_object(g.workspace_id,g.role order by g.rowid) FROM ${invitationGrants} g WHERE g.organization_id=${invites}.organization_id AND g.invite=${invites}.id)`
const invitation = { ...getTableColumns(invites), grants: inviteAccess }

const decode = (row: { role: string; grants: string }) =>
  membership.parse({ role: row.role, grants: JSON.parse(row.grants) })

const hour = 3600_000

function token() {
  return crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "")
}

function provision(db: D1Database, user: Principal, name: string, organizationId: string) {
  const initial = emptyOrganization(user.name)
  const settings = { name, displayName: user.name, selected: "", preferences: initial.preferences, events: [] }

  const orm = drizzle(db)

  return [
    prepared(
      db,
      orm
        .insert(organizations)
        .values({ id: organizationId, revision: 0, writeId: crypto.randomUUID(), settings: JSON.stringify(settings) })
    ),
    prepared(db, orm.insert(members).values({ organizationId, userId: user.id, role: "Owner" }))
  ]
}

function activate(db: D1Database, user: Principal, organizationId: string, workspaceId: string) {
  return prepared(
    db,
    drizzle(db)
      .insert(organizationSessions)
      .values({ sessionId: user.session, userId: user.id, organizationId, workspaceId })
      .onConflictDoUpdate({ target: organizationSessions.sessionId, set: { organizationId, workspaceId } })
  )
}

export async function directory(db: D1Database, user: Principal) {
  const orm = drizzle(db)

  const list = orm
    .select({
      organizationId: members.organizationId,
      role: members.role,
      grants: memberAccess,
      name: sql<string>`json_extract(${organizationProjection.settings},'$.name')`
    })
    .from(members)
    .innerJoin(organizationProjection, eq(organizationProjection.organizationId, members.organizationId))
    .where(eq(members.userId, user.id))
    .orderBy(sql`${members}.rowid`)

  const [orgs, active, workspaceRows] = await orm.batch([
    list,
    orm
      .select({ organizationId: organizationSessions.organizationId, workspaceId: organizationSessions.workspaceId })
      .from(organizationSessions)
      .where(eq(organizationSessions.sessionId, user.session)),
    orm
      .select({
        organizationId: workspaces.organizationId,
        workspaceId: workspaces.id,
        label: sql<string>`json_extract(${workspaces.data},'$.name')`
      })
      .from(workspaces)
      .innerJoin(
        members,
        and(
          eq(workspaces.organizationId, members.organizationId),
          eq(members.userId, user.id),
          eq(members.role, "Member")
        )
      )
  ])

  if (!orgs.length) {
    // A transferred personal organization cannot be reclaimed on a later sign-in.
    const existing = await orm
      .select({ organizationId: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, user.id))
      .get()

    const id = existing ? crypto.randomUUID() : user.id

    try {
      await db.batch(provision(db, user, "", id))
    } catch (err) {
      if (!(await list.get())) {
        throw err
      }
    }

    orgs.push(...(await list.all()))
  }

  const choices: Array<Identity & { label: string }> = []

  for (const row of orgs) {
    const { role, grants } = decode(row)
    const base = { user: user.id, organizationId: row.organizationId, name: row.name, role }
    const name = row.name || "My organization"

    if (role !== "Member") {
      choices.push({ ...base, access: role, workspaceId: "", label: name })
    } else {
      for (const c of workspaceRows.filter((c) => c.organizationId === row.organizationId)) {
        const access = grants[c.workspaceId]

        if (access) {
          choices.push({ ...base, access, workspaceId: c.workspaceId, label: name + " / " + c.label })
        }
      }
    }
  }

  const current = active[0]

  const session =
    choices.find((c) => c.organizationId === current?.organizationId && c.workspaceId === current.workspaceId) ??
    choices.find((c) => c.organizationId === current?.organizationId) ??
    choices[0]

  return { choices, session }
}

function manageable(actor: Identity, other: { role: string; grants: Assignment["grants"] }) {
  if (other.role === "Owner") {
    return false
  }

  if (actor.role !== "Member") {
    return true
  }

  return (
    actor.access === "Admin" &&
    other.role === "Member" &&
    Object.keys(other.grants).length === 1 &&
    !!other.grants[actor.workspaceId]
  )
}

function canEditMember(actor: Identity, target: ReturnType<typeof decode>) {
  return (
    manageable(actor, target) ||
    (actor.role === "Member" &&
      actor.access === "Admin" &&
      target.role === "Member" &&
      !!target.grants[actor.workspaceId])
  )
}

function status(i: Pick<Invitation, "accepted" | "revoked" | "expires">) {
  if (i.accepted) {
    return "Accepted"
  }

  if (i.revoked) {
    return "Revoked"
  }

  return i.expires <= Date.now() ? "Expired" : "Pending"
}

async function roster(db: D1Database, a: Identity) {
  const orm = drizzle(db)

  const memberRows = await orm
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: members.role,
      grants: memberAccess,
      active: sql<
        number | null
      >`(select max(${sessions.updatedAt}) from ${sessions} where ${sessions.userId}=${users.id})`
    })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(eq(members.organizationId, a.organizationId))
    .orderBy(sql`${members.role}='Owner' DESC`, users.name)

  const invitations = await orm
    .select({
      id: invites.id,
      email: invites.email,
      role: invites.role,
      grants: inviteAccess,
      expires: invites.expires,
      accepted: invites.accepted,
      revoked: invites.revoked
    })
    .from(invites)
    .where(eq(invites.organizationId, a.organizationId))
    .orderBy(sql`rowid desc`)

  const visible = memberRows
    .map((m) => ({ ...m, ...decode(m) }))
    .filter((m) => a.role !== "Member" || m.role !== "Member" || m.grants[a.workspaceId])

  return reply({
    members: visible.map((m) => ({
      ...m,
      manageable: canEditMember(a, m),
      grants: a.role === "Member" && m.grants[a.workspaceId] ? { [a.workspaceId]: m.grants[a.workspaceId] } : m.grants
    })),
    invitations: invitations.map((i) => ({ ...i, ...decode(i), status: status(i) })).filter((i) => manageable(a, i))
  })
}

async function accept(db: D1Database, user: Principal, secret: string) {
  const orm = drizzle(db)
  const digest = await hash(secret)

  const invite = await orm
    .select(invitation)
    .from(invites)
    .where(and(eq(invites.digest, digest), eq(invites.email, user.email.toLowerCase())))
    .get()

  if (!invite || status(invite) !== "Pending") {
    return problem("This invitation expired, was used or belongs to a different email.", 403)
  }

  const access = decode(invite)
  const workspaceId = Object.keys(access.grants)[0] ?? ""

  if (
    await orm
      .select({ role: members.role })
      .from(members)
      .where(and(eq(members.organizationId, invite.organizationId), eq(members.userId, user.id)))
      .get()
  ) {
    return problem("You already belong to this organization.", 409)
  }

  const now = Date.now()

  const result = await atomic(db, [
    prepared(
      db,
      orm.insert(members)
        .select(sql`SELECT organization_id,${user.id},role FROM ${invites} WHERE id=${invite.id} AND accepted IS NULL AND revoked IS NULL AND expires>${now} AND digest=${digest}
 AND EXISTS(SELECT 1 FROM ${members} m WHERE m.organization_id=${invites.organizationId} AND m.user_id=${invites.issuer})`)
    ),
    guard(db, sql`changes()=1`),
    prepared(
      db,
      orm
        .insert(workspaceGrants)
        .select(
          sql`select organization_id,workspace_id,role,${user.id} from ${invitationGrants} where invite=${invite.id} order by rowid`
        )
    ),
    prepared(db, orm.update(invites).set({ accepted: now }).where(eq(invites.id, invite.id))),
    prepared(
      db,
      orm
        .update(organizations)
        .set({ revision: sql`${organizations.revision}+1` })
        .where(eq(organizations.id, invite.organizationId))
    )
  ])

  if (!result) {
    return conflict()
  }

  await activate(db, user, invite.organizationId, workspaceId).run()

  return reply({ ok: true })
}

export async function manageOrganizations(
  request: Request,
  db: D1Database,
  user: Principal,
  context: Awaited<ReturnType<typeof directory>>
) {
  const a = context.session

  if (!a) {
    return forbidden()
  }

  const admin = a.access === "Owner" || a.access === "Admin"

  if (request.method === "GET") {
    return admin ? roster(db, a) : forbidden()
  }

  if (request.method !== "POST") {
    return problem("Use POST", 405)
  }

  const result = command.safeParse(await request.json().catch(() => null))

  if (!result.success) {
    return problem("Check the organization or invitation details.")
  }

  const action = result.data

  if (action.action === "switch") {
    const next = context.choices.find(
      (c) => c.organizationId === action.organizationId && c.workspaceId === action.workspaceId
    )

    if (!next) {
      return forbidden()
    }

    await activate(db, user, next.organizationId, next.workspaceId).run()

    return reply({ ok: true })
  }

  if (action.action === "create") {
    const id = crypto.randomUUID()
    await db.batch([...provision(db, user, action.name, id), activate(db, user, id, "")])

    return reply({ ok: true })
  }

  if (action.action === "accept") {
    return accept(db, user, action.token)
  }

  if (!admin) {
    return forbidden()
  }

  const orm = drizzle(db)

  const rows = await orm
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.organizationId, a.organizationId))

  const valid = (v: Assignment) => {
    const ids = Object.keys(v.grants)

    return (
      manageable(a, v) &&
      (v.role === "Admin" ? ids.length === 0 : ids.length > 0 && ids.every((id) => rows.some((r) => r.id === id)))
    )
  }

  if (action.action === "invite" || action.action === "renew" || action.action === "revoke") {
    let email: string
    let grant: Assignment

    if (action.action === "invite") {
      email = action.email
      grant = action
    } else {
      const invite = await orm
        .select(invitation)
        .from(invites)
        .where(and(eq(invites.id, action.id), eq(invites.organizationId, a.organizationId)))
        .get()

      if (!invite || invite.accepted || invite.revoked || !manageable(a, decode(invite))) {
        return forbidden()
      }

      if (action.action === "revoke") {
        await orm
          .update(invites)
          .set({ revoked: Date.now() })
          .where(and(eq(invites.id, invite.id), isNull(invites.accepted)))

        return reply({ ok: true })
      }

      grant = assignmentFrom(invite)
      email = invite.email
    }

    if (!valid(grant)) {
      return forbidden()
    }

    if (
      await orm
        .select({ id: users.id })
        .from(members)
        .innerJoin(users, eq(users.id, members.userId))
        .where(and(eq(members.organizationId, a.organizationId), eq(users.email, email)))
        .get()
    ) {
      return problem("This person already belongs to the organization.", 409)
    }

    const code = token()
    const expires = Date.now() + 7 * 24 * hour
    const replacement = action.action === "renew" ? action.id : ""
    const created = crypto.randomUUID()
    await orm.batch([
      orm
        .update(invites)
        .set({ revoked: Date.now() })
        .where(
          and(
            eq(invites.organizationId, a.organizationId),
            eq(invites.email, email),
            isNull(invites.accepted),
            isNull(invites.revoked),
            or(eq(invites.id, replacement), eq(invites.issuer, user.id))
          )
        ),
      orm.insert(invites).values({
        id: created,
        organizationId: a.organizationId,
        issuer: user.id,
        email,
        role: grant.role,

        digest: await hash(code),
        expires
      }),
      ...Object.entries(grant.grants).map(([workspaceId, role]) =>
        orm.insert(invitationGrants).values({ organizationId: a.organizationId, workspaceId, role, invite: created })
      )
    ])

    return reply({ link: new URL("/join#" + code, request.url).href, expires }, 201)
  }

  if (!("id" in action) || action.id === user.id) {
    return forbidden()
  }

  const member = and(eq(members.organizationId, a.organizationId), eq(members.userId, action.id))
  const previous = await orm.select({ role: members.role, grants: memberAccess }).from(members).where(member).get()

  if (!previous) {
    return forbidden()
  }

  const target = decode(previous)
  const writes: D1PreparedStatement[] = []

  if (action.action === "transfer") {
    if (a.role !== "Owner" || target.role !== "Admin") {
      return forbidden()
    }

    writes.push(
      prepared(
        db,
        orm
          .update(members)
          .set({ role: "Admin" })
          .where(
            and(
              eq(members.organizationId, a.organizationId),
              eq(members.userId, user.id),
              eq(members.role, "Owner"),
              sql`EXISTS (select 1 from ${members} where organization_id=${a.organizationId} and user_id=${action.id} and role='Admin')`
            )
          )
      ),
      prepared(
        db,
        orm
          .update(members)
          .set({ role: "Owner" })
          .where(and(member, eq(members.role, "Admin"), sql`changes()=1`))
      ),
      guard(db, sql`changes()=1`)
    )
  } else {
    if (!canEditMember(a, target)) {
      return forbidden()
    }

    if (action.action === "update" && !valid(action)) {
      return forbidden()
    }

    const grants = { ...target.grants }

    if (a.role === "Member") {
      if (action.action === "update") {
        grants[a.workspaceId] = action.grants[a.workspaceId]
      } else {
        delete grants[a.workspaceId]
      }
    }

    const role = action.action === "update" ? action.role : target.role
    const current = and(member, eq(members.role, previous.role), eq(memberAccess, previous.grants))
    const scoped = a.role === "Member" && Object.keys(grants).length > 0

    if (action.action === "update" || scoped) {
      const remaining = action.action === "update" && a.role !== "Member" ? action.grants : grants
      writes.push(
        prepared(db, orm.update(members).set({ role }).where(current)),
        guard(db, sql`changes()=1`),
        prepared(
          db,
          orm
            .delete(workspaceGrants)
            .where(and(eq(workspaceGrants.organizationId, a.organizationId), eq(workspaceGrants.userId, action.id)))
        ),
        ...Object.entries(remaining).map(([workspaceId, role]) =>
          prepared(
            db,
            orm
              .insert(workspaceGrants)
              .values({ organizationId: a.organizationId, userId: action.id, workspaceId, role })
          )
        )
      )
    } else {
      writes.push(prepared(db, orm.delete(members).where(current)), guard(db, sql`changes()=1`))
    }
  }

  writes.push(
    prepared(
      db,
      orm
        .update(invites)
        .set({ revoked: Date.now() })
        .where(
          and(
            eq(invites.issuer, action.id),
            eq(invites.organizationId, a.organizationId),
            isNull(invites.accepted),
            a.workspaceId ? sql`exists(select 1 from json_each(${inviteAccess}) where key=${a.workspaceId})` : undefined
          )
        )
    ),
    prepared(
      db,
      orm
        .update(organizations)
        .set({ revision: sql`${organizations.revision}+1` })
        .where(eq(organizations.id, a.organizationId))
    )
  )
  const written = await atomic(db, [...membershipChecks(db, a), ...writes])

  if (!written) {
    return conflict()
  }

  return reply({ ok: true })
}

function assignmentFrom(invite: Invitation): Assignment {
  const value = decode(invite)

  if (value.role === "Owner") {
    throw new Error("Invalid invitation role")
  }

  return { role: value.role, grants: value.grants }
}
