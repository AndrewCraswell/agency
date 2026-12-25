import { and, eq, gt, isNull, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { batchInput, hash, publicationInput, resourceId } from "../../application/deliveryPolicy.ts"
import { correctionInput } from "../../application/deliveryRecovery.ts"
import type { OrganizationService } from "../../application/organization"
import type { Snapshot } from "../../application/ports"
import { planDecision, planReservations } from "../../application/publicationPlan.ts"
import { publications } from "../../db/schema.ts"
import {
  reportSnapshots,
  connectionPortals,
  channelLinks,
  reviewDecisions,
  reservationBatches,
  reportLinks,
  deliveries,
  deliveryAttempts,
  apiReceipts,
  reservations as slotsTable
} from "../../db/schema.ts"
import { frozenReport } from "../../domain/clientCopy.ts"
import { invitePlatforms } from "../../domain/connections.ts"
import { canManage, canSchedule } from "../../domain/identity.ts"
import { platformByName, type Organization } from "../../domain/model.ts"
import { activityTargets } from "../activityTargets.ts"
import { link, portalWrites } from "./connectionPortals.server.ts"
import { prepareCorrection } from "./corrections.server.ts"
import { saveDecision, decisionDetails } from "./decisionStore.server.ts"
import { scheduledJobs } from "./enqueue.server.ts"
import { apiProblem } from "./http.server.ts"
import type { Access } from "./organizationRoutes.server"
import { enqueue } from "./outbox.server.ts"
import { pagination, slicePage } from "./pagination.server.ts"
import { prepared } from "./prepared.server.ts"
import { preparePublication, publication, retry } from "./publications.server.ts"
import { editSchedule, scheduleTag } from "./scheduleChanges.server.ts"
import { steps } from "./simulation.server.ts"
import {
  activityStatement,
  expireReportLinks,
  atomic,
  membershipChecks,
  resourceStatements,
  unchanged
} from "./transactions.server.ts"

const connectionInput = z.strictObject({
  platforms: z
    .array(invitePlatforms)
    .min(1)
    .max(100)
    .refine((list) => new Set(list).size === list.length)
})

const shareInput = z.strictObject({ snapshotRevision: z.number().int().positive() })

const routes = [
  ["correction", /^posts\/([\w-]+)\/corrections$/],
  ["decision", /^reviews\/([\w-]+)\/decisions(?:\/([\w-]+))?$/],
  ["request", /^workspaces\/([\w-]+)\/connection-requests$/],
  ["access", /^connection-requests\/([\w-]+)$/],
  ["reservation", /^reservation-batches(?:\/([\w-]+))?$/],
  ["publication", /^publications(?:\/([\w-]+))?$/],
  ["attempt", /^deliveries\/([\w-]+)\/attempts(?:\/([\w-]+))?$/],
  ["snapshot", /^reports\/([\w-]+)\/snapshots\/([1-9]\d{0,14})$/],
  ["share", /^reports\/([\w-]+)\/shares(?:\/([\w-]+))?$/]
] as const

function match(path: string) {
  for (const [kind, pattern] of routes) {
    const parts = pattern.exec(path)

    if (!parts || parts.slice(1).some((p) => p && !resourceId.safeParse(p).success)) {
      continue
    }

    const [, parent = "", child = ""] = parts
    const single = kind === "publication" || kind === "reservation" || kind === "access"
    const id = single ? parent : child

    return { kind, parent, id }
  }
}

type Route = NonNullable<ReturnType<typeof match>>

type Context = Access & Route & { view: Organization; state: Snapshot; now: number; root: string; path: string }

type Plan = { workspaceId: string; body: { id: string }; statements: D1PreparedStatement[] }

const errors = {
  missing: [404, "Resource not found."],
  forbidden: [403, "Access denied."],
  invalid: [422, "Check the request fields."],
  conflict: [409, "This request conflicts with the current resource."],
  stale_attempt: [412, "This delivery has a newer attempt."],
  tooLarge: [413, "Request too large."],
  invalid_json: [400, "Check the JSON body."],
  invalid_key: [400, "Provide a valid Idempotency-Key."],
  unsupported_media_type: [415, "Use application/json."],
  method_not_allowed: [405, "Method not allowed."],
  invalid_query: [400, "Check the query parameters."],
  unavailable: [503, "Service unavailable."]
} as const

type Fault = keyof typeof errors

function connectionStatus(
  view: Organization,
  workspaceId: string,
  id: string,
  platforms: z.infer<typeof steps>,
  expires: number
) {
  const targets = platforms.map(({ platform, accountId }) => {
    if (!accountId) {
      return { platform, state: "pending" }
    }

    const accounts = view.accounts.filter(
      (a) => a.id === accountId && a.workspaceId === workspaceId && platformByName.get(a.platform) === platform
    )

    let state = "pending"

    if (accounts.some((a) => a.state === "Connecting")) {
      state = "connecting"
    }

    if (accounts.some((a) => a.state === "Failed")) {
      state = "failed"
    }

    if (accounts.some((a) => ["Connected", "Sample"].includes(a.state))) {
      state = "connected"
    }

    return { platform, state }
  })

  return { id, workspaceId, targets, expiresAt: new Date(expires).toISOString() }
}

async function snapshot(ctx: Context, revision: number) {
  const row = await drizzle(ctx.db)
    .select({ content: reportSnapshots.content })
    .from(reportSnapshots)
    .where(
      and(
        eq(reportSnapshots.organizationId, ctx.organizationId),
        eq(reportSnapshots.report, ctx.parent),
        eq(reportSnapshots.revision, revision)
      )
    )
    .get()

  const content = row?.content

  if (content) {
    return frozenReport.parse(JSON.parse(content))
  }
}

function canReadWorkspace(ctx: Context, id: string) {
  return id ? ctx.view.workspaces.some((c) => c.id === id) : ctx.actor?.role !== "Member"
}

async function read(ctx: Context) {
  const { db, organizationId, view, parent, id, kind, root, now } = ctx
  const visible = (workspaceId: string) => canReadWorkspace(ctx, workspaceId)

  if (kind === "snapshot") {
    if (!view.reports.some((r) => r.id === parent)) {
      return
    }

    const revision = Number(id)
    const report = await snapshot(ctx, revision)

    if (!report) {
      return
    }

    const { copy, measurements } = report

    const sections = [
      { heading: copy.title, body: copy.body },
      ...copy.groups.map((group) => ({
        heading: group.title,
        body: group.rows.map((row) => [row.label, row.value, row.detail].filter(Boolean).join(" ")).join("\n")
      }))
    ]

    if (copy.next) {
      sections.push({ heading: "Next steps", body: copy.next })
    }

    return {
      id: parent,
      revision,
      period: copy.period,
      metrics: measurements,
      sections
    }
  }

  if (kind === "access") {
    const row = await drizzle(db)
      .select()
      .from(connectionPortals)
      .where(
        and(
          eq(connectionPortals.organizationId, organizationId),
          eq(connectionPortals.id, id),
          gt(connectionPortals.expires, now),
          isNull(connectionPortals.revoked)
        )
      )
      .get()

    if (row && visible(row.workspaceId)) {
      const records = steps.parse(JSON.parse(row.steps))

      return {
        ...connectionStatus(view, row.workspaceId, id, records, row.expires),
        portalUrl: ctx.simulation ? await link(ctx.simulation.origin, ctx.simulation.secret, id) : undefined
      }
    }

    return
  }

  if (kind === "share") {
    const row = await drizzle(db)
      .select({
        workspaceId: reportLinks.workspaceId,
        expires: reportLinks.expires,
        revision: sql<number>`json_extract(${reportLinks.content},'$.snapshotRevision')`
      })
      .from(reportLinks)
      .where(
        and(
          eq(reportLinks.organizationId, organizationId),
          eq(reportLinks.report, parent),
          eq(reportLinks.id, id),
          isNull(reportLinks.revoked),
          gt(reportLinks.expires, now)
        )
      )
      .get()

    if (row?.revision && visible(row.workspaceId)) {
      return { id, reportId: parent, snapshotRevision: row.revision, expiresAt: new Date(row.expires).toISOString() }
    }

    return
  }

  if (kind === "attempt") {
    const row = await drizzle(db)
      .select({ workspaceId: deliveries.workspaceId, state: deliveryAttempts.state })
      .from(deliveryAttempts)
      .innerJoin(
        deliveries,
        and(
          eq(deliveryAttempts.organizationId, deliveries.organizationId),
          eq(deliveryAttempts.delivery, deliveries.id)
        )
      )
      .where(
        and(
          eq(deliveryAttempts.organizationId, organizationId),
          eq(deliveryAttempts.delivery, parent),
          eq(deliveryAttempts.id, id)
        )
      )
      .get()

    if (row && visible(row.workspaceId)) {
      return { id, deliveryId: parent, state: row.state }
    }

    return
  }

  if (kind === "publication") {
    return publication(
      ctx,
      root,
      id,
      view.workspaces.map((c) => c.id)
    )
  }

  const orm = drizzle(db)

  if (kind === "decision") {
    const row = await orm
      .select()
      .from(reviewDecisions)
      .where(
        and(
          eq(reviewDecisions.organizationId, organizationId),
          eq(reviewDecisions.review, parent),
          eq(reviewDecisions.id, id)
        )
      )
      .get()

    if (row && visible(row.workspaceId) && (ctx.actor?.access !== "Reviewer" || row.actor === ctx.actor.user)) {
      return decisionDetails(db, row)
    }

    return
  }

  const batch = await orm
    .select()
    .from(reservationBatches)
    .where(and(eq(reservationBatches.organizationId, organizationId), eq(reservationBatches.id, id)))
    .get()

  if (!batch || !visible(batch.workspaceId)) {
    return
  }

  const slots = await orm
    .select()
    .from(slotsTable)
    .where(and(eq(slotsTable.organizationId, organizationId), eq(slotsTable.batch, id)))
    .orderBy(sql`rowid`)

  return {
    id,
    reservations: slots.map((r) => ({
      id: r.id,
      instant: new Date(r.instant).toISOString(),
      slot: {
        postId: r.post,
        target: { destinationId: r.destination, contentVersion: r.version },
        localTime: r.localTime,
        zone: r.zone,
        offset: r.offset ?? undefined
      }
    }))
  }
}

async function prepare(
  ctx: Context,
  input: z.infer<ReturnType<typeof z.json>>,
  attempt: string | null
): Promise<Plan | Fault> {
  const { db, organizationId, parent, view, state, now, actor, user, root } = ctx
  const id = crypto.randomUUID()

  switch (ctx.kind) {
    case "request": {
      const parsed = connectionInput.safeParse(input)

      if (!parsed.success) {
        return "invalid"
      }

      if (!view.workspaces.some((c) => c.id === parent)) {
        return "missing"
      }

      const expires = now + 7 * 86400000
      const platforms = parsed.data.platforms

      if (!ctx.simulation) {
        return "unavailable"
      }

      const orm = drizzle(db)

      const targets = platforms.map((platform) => ({ id: crypto.randomUUID(), platform }))

      return {
        workspaceId: parent,
        body: connectionStatus(view, parent, id, targets, expires),
        statements: [
          prepared(
            db,
            orm
              .insert(channelLinks)
              .values({ organizationId, workspaceId: parent, profile: crypto.randomUUID() })
              .onConflictDoNothing()
          ),
          ...portalWrites(db, {
            organizationId,
            workspaceId: parent,
            id,
            expires,
            created: targets,
            sender: view.displayName
          })
        ]
      }
    }

    case "share": {
      const parsed = shareInput.safeParse(input)

      if (!parsed.success) {
        return "invalid"
      }

      const report = view.reports.find((r) => r.id === parent)

      if (!report) {
        return "missing"
      }

      const { snapshotRevision } = parsed.data
      const copy = (await snapshot(ctx, snapshotRevision))?.copy

      if (!copy) {
        return "missing"
      }

      const expires = now + 30 * 86400000
      const body = { id, reportId: parent, snapshotRevision, expiresAt: new Date(expires).toISOString() }

      return {
        workspaceId: report.workspaceId,
        body,
        statements: [
          expireReportLinks(db, organizationId, parent, now),
          prepared(
            db,
            drizzle(db)
              .insert(reportLinks)
              .values({
                id,
                organizationId,
                report: parent,
                workspaceId: report.workspaceId,
                content: JSON.stringify({ viewer: null, recipient: null, copy, snapshotRevision }),
                created: now,
                expires
              })
          )
        ]
      }
    }

    case "decision": {
      const result = await planDecision(
        state,
        view,
        parent,
        input,
        actor && user ? { identity: actor, ...user } : undefined,
        new Date(now),
        activityTargets
      )

      if (!(result instanceof Object)) {
        return result
      }

      return {
        workspaceId: result.workspaceId,
        body: result.receipt,
        statements: [
          ...resourceStatements(db, organizationId, result.batch),
          ...(await scheduledJobs(db, organizationId, result.batch, actor)),
          ...saveDecision(db, organizationId, result.workspaceId, actor?.user ?? "sample", result.receipt, now)
        ]
      }
    }

    case "reservation": {
      const parsed = batchInput.safeParse(input)

      if (!parsed.success) {
        return "invalid"
      }

      const { slots } = parsed.data
      const reservations = await planReservations(view, slots, now)

      if (!reservations) {
        return "conflict"
      }

      const workspaces = new Set(slots.map((slot) => view.posts.find((p) => p.id === slot.postId)?.workspaceId))
      const workspaceId = workspaces.size > 1 ? "" : workspaces.values().next().value

      if (!workspaceId) {
        return "invalid"
      }

      const body = { id, reservations }

      const keys = slots.flatMap((slot) => [
        { kind: "posts" as const, id: slot.postId },
        { kind: "accounts" as const, id: slot.target.destinationId }
      ])

      return {
        workspaceId,
        body,
        statements: [
          unchanged(db, organizationId, state.revision, [
            ...keys,
            ...Array.from(workspaces, (c) => ({ kind: "preferences" as const, id: "paused-" + (c ?? "") }))
          ]),
          prepared(
            db,
            drizzle(db)
              .insert(reservationBatches)
              .values({ organizationId, id, workspaceId, actor: actor?.user ?? "sample", created: now })
          ),
          ...reservations.map((row) =>
            prepared(
              db,
              drizzle(db)
                .insert(slotsTable)
                .values({
                  workspaceId,
                  organizationId,
                  id: row.id,
                  batch: id,
                  post: row.slot.postId,
                  destination: row.slot.target.destinationId,
                  version: row.slot.target.contentVersion,
                  instant: Date.parse(row.instant),
                  localTime: row.slot.localTime,
                  zone: row.slot.zone,
                  offset: row.slot.offset
                })
            )
          )
        ]
      }
    }

    case "publication": {
      const parsed = publicationInput.safeParse(input)

      if (!parsed.success) {
        return "invalid"
      }

      return preparePublication(ctx, view, root, parsed.data, state.revision, now)
    }

    case "attempt":
      return retry(ctx, state, view, parent, now, attempt)
    case "correction": {
      const parsed = correctionInput.safeParse(input)

      return parsed.success ? prepareCorrection(ctx, state, view, parent, parsed.data, now) : "invalid"
    }

    case "snapshot":
    case "access":
      return "missing"
  }
}

export async function commandRoutes(request: Request, service: OrganizationService, state: Snapshot, access: Access) {
  const { db, organizationId, actor, headers } = access
  const url = new URL(request.url)
  const root = "/api/organizations/" + (actor?.organizationId ?? "sample")
  const path = url.pathname

  function problem(code: Fault) {
    const [status, title] = errors[code]

    return apiProblem(status, code, title, headers)
  }

  const route = path.startsWith(root + "/") ? match(path.slice(root.length + 1)) : undefined

  if (!route) {
    return problem("missing")
  }

  const { kind, id, parent } = route
  const method = request.method
  const scheduled = kind === "reservation" || kind === "publication"
  const removable = kind === "share" || kind === "access" || scheduled
  const allowed = kind === "correction" ? ["POST"] : ["GET"]

  if (!id && kind !== "correction") {
    allowed.unshift("POST")
  }

  if (id && kind === "publication") {
    allowed.push("PATCH")
  }

  if (id && removable) {
    allowed.push("DELETE")
  }

  if (!allowed.includes(method)) {
    headers.set("Allow", allowed.join(", "))

    return problem("method_not_allowed")
  }

  if (url.search && (id || method !== "GET")) {
    return problem("invalid_query")
  }

  if (kind === "decision") {
    if (method === "POST" && actor && actor.access !== "Reviewer") {
      return problem("forbidden")
    }
  } else if (kind === "reservation" || kind === "publication" || kind === "attempt" || kind === "correction") {
    if (!canSchedule(actor)) {
      return problem("forbidden")
    }
  } else if (!canManage(actor) && kind !== "snapshot") {
    return problem("forbidden")
  }

  const view = await service.resourcesForApi(state.document)
  const now = Date.now()
  const ctx = { ...route, ...access, view, state, root, path, now }

  if (!id && method === "GET") {
    const query = z
      .strictObject({ ...pagination, workspaceId: resourceId.optional() })
      .safeParse(Object.fromEntries(url.searchParams))

    if (!query.success || url.searchParams.size !== new Set(url.searchParams.keys()).size) {
      return problem("invalid_query")
    }

    const authorized = view.workspaces
      .filter((w) => !query.data.workspaceId || query.data.workspaceId === w.id)
      .map((w) => w.id)

    const scope = sql`(select value from json_each(${JSON.stringify(authorized)}))`
    const orm = drizzle(db)

    const ids = async () => {
      if (kind === "attempt") {
        return orm
          .select({ id: deliveryAttempts.id })
          .from(deliveryAttempts)
          .innerJoin(
            deliveries,
            and(
              eq(deliveries.organizationId, deliveryAttempts.organizationId),
              eq(deliveries.id, deliveryAttempts.delivery)
            )
          )
          .where(
            and(
              eq(deliveryAttempts.organizationId, organizationId),
              eq(deliveryAttempts.delivery, parent),
              sql`${deliveries.workspaceId} in ${scope}`
            )
          )
          .orderBy(deliveryAttempts.created, deliveryAttempts.id)
      }

      if (kind === "decision") {
        return orm
          .select({ id: reviewDecisions.id })
          .from(reviewDecisions)
          .where(
            and(
              eq(reviewDecisions.organizationId, organizationId),
              eq(reviewDecisions.review, parent),
              sql`${reviewDecisions.workspaceId} in ${scope}`,
              actor?.access === "Reviewer" ? eq(reviewDecisions.actor, actor.user) : undefined
            )
          )
          .orderBy(reviewDecisions.created, reviewDecisions.id)
      }

      if (kind === "request" || kind === "share") {
        const table = kind === "request" ? connectionPortals : reportLinks

        return orm
          .select({ id: table.id })
          .from(table)
          .where(
            and(
              eq(table.organizationId, organizationId),
              sql`${table.workspaceId} in ${scope}`,
              eq("report" in table ? table.report : table.workspaceId, parent),
              isNull(table.revoked),
              gt(table.expires, now)
            )
          )
          .orderBy(table.expires, table.id)
      }

      const table = kind === "reservation" ? reservationBatches : publications

      return orm
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.organizationId, organizationId), sql`${table.workspaceId} in ${scope}`))
        .orderBy(table.created, table.id)
    }

    return slicePage(access, url, await ids(), query.data, (item) =>
      read({ ...ctx, id: item.id, kind: kind === "request" ? "access" : kind })
    )
  }

  if (id) {
    const result = await read(ctx)

    if (!result) {
      return problem("missing")
    }

    if (scheduled) {
      const tag = await scheduleTag(JSON.stringify(result))
      headers.set("ETag", tag)

      if (method !== "GET") {
        return editSchedule(request, ctx, kind === "reservation", tag)
      }
    }

    if (method === "GET") {
      return Response.json(result, { headers })
    }

    const orm = drizzle(db)

    const revocation = prepared(
      db,
      kind === "share"
        ? orm
            .update(reportLinks)
            .set({ revoked: now })
            .where(
              and(
                eq(reportLinks.organizationId, organizationId),
                eq(reportLinks.report, parent),
                eq(reportLinks.id, id),
                isNull(reportLinks.revoked)
              )
            )
        : orm
            .update(connectionPortals)
            .set({ revoked: now })
            .where(and(eq(connectionPortals.organizationId, organizationId), eq(connectionPortals.id, id)))
    )

    const revoked = await atomic(db, [...membershipChecks(db, actor), revocation])

    if (!revoked) {
      return problem("forbidden")
    }

    return new Response(null, { status: 204, headers })
  }

  const key = request.headers.get("Idempotency-Key") ?? ""

  if (!key || !resourceId.safeParse(key).success) {
    return problem("invalid_key")
  }

  const raw = await request.text()

  if (raw.length > 400000) {
    return problem("tooLarge")
  }

  let input: z.infer<ReturnType<typeof z.json>> = null

  if (kind === "attempt") {
    if (raw) {
      return problem("invalid")
    }
  } else {
    if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return problem("unsupported_media_type")
    }

    try {
      input = z.json().parse(JSON.parse(raw))
    } catch {
      return problem("invalid_json")
    }
  }

  const attempt = kind === "attempt" ? request.headers.get("If-Match") : null

  const intent = await hash(
    JSON.stringify([path, input, attempt], (_, v) =>
      v instanceof Object && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
        : v
    )
  )

  const actorId = actor?.user ?? "sample"

  async function created(location: string, response: string) {
    if (kind === "request" && ctx.simulation) {
      const saved = JSON.parse(response)
      response = JSON.stringify({
        ...saved,
        portalUrl: await link(ctx.simulation.origin, ctx.simulation.secret, saved.id)
      })
    }

    headers.set("Location", location)
    headers.set("Content-Type", "application/json")

    return new Response(response, { status: 201, headers })
  }

  async function replay() {
    const prior = await drizzle(db)
      .select({
        intent: apiReceipts.intent,
        workspaceId: apiReceipts.workspaceId,
        location: apiReceipts.location,
        response: apiReceipts.response
      })
      .from(apiReceipts)
      .where(
        and(
          eq(apiReceipts.organizationId, organizationId),
          eq(apiReceipts.actor, actorId),
          eq(apiReceipts.operation, kind),
          eq(apiReceipts.requestKey, key)
        )
      )
      .get()

    if (!prior) {
      return
    }

    if (!canReadWorkspace(ctx, prior.workspaceId)) {
      return problem("forbidden")
    }

    return prior.intent === intent ? created(prior.location, prior.response) : problem("conflict")
  }

  const existing = await replay()

  if (existing) {
    return existing
  }

  const plan = await prepare(ctx, input, attempt)

  if (!(plan instanceof Object)) {
    return (await replay()) ?? problem(plan)
  }

  const collections = new Map([
    ["request", root + "/connection-requests"],
    ["correction", root + "/posts"]
  ])

  const collection = collections.get(kind) ?? path
  const location = collection + "/" + plan.body.id
  const response = JSON.stringify(plan.body)

  const receipt = prepared(
    db,
    drizzle(db).insert(apiReceipts).values({
      organizationId,
      actor: actorId,
      operation: kind,
      requestKey: key,
      intent,
      location,
      workspaceId: plan.workspaceId,
      response,
      created: now
    })
  )

  const statements = [
    ...membershipChecks(db, actor),
    receipt,
    ...plan.statements,
    enqueue(db, organizationId, kind + ".created", { id: plan.body.id, workspaceId: plan.workspaceId })
  ]

  if (kind !== "decision" && kind !== "access" && kind !== "snapshot") {
    const descriptions = {
      publication: {
        action: "Publishing",
        detail: "queued a post for simulated publishing",
        target: activityTargets.planner
      },
      request: {
        action: "Accounts",
        detail: "created an account connection request",
        target: activityTargets.accounts
      },
      reservation: { action: "Planning", detail: "reserved publishing time", target: activityTargets.planner },
      share: { action: "Reports", detail: "created a report link", target: activityTargets.reports },
      attempt: { action: "Publishing", detail: "requested another delivery attempt", target: activityTargets.planner },
      correction: {
        action: "Publishing",
        detail: "created a correction for one destination",
        target: activityTargets.planner
      }
    }

    const entry = {
      id: crypto.randomUUID(),
      workspaceId: plan.workspaceId,
      at: new Date(now).toISOString(),
      actor: (access.user?.name ?? view.displayName).slice(0, 250),
      ...descriptions[kind]
    }

    statements.push(activityStatement(db, organizationId, entry))
  }

  const saved = await atomic(db, statements)

  if (!saved) {
    return (await replay()) ?? problem("conflict")
  }

  return created(location, response)
}
