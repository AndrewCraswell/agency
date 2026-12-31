import { activityTargets } from "./adapters/activityTargets.ts"
import { scopeKey } from "./adapters/scope"
import { connections } from "./adapters/server/accountConnections.server"
import { advertisingRoute } from "./adapters/server/advertising.server.ts"
import { auth, type Bindings } from "./adapters/server/auth.server"
import { background } from "./adapters/server/background.server.ts"
import { composeLookup } from "./adapters/server/composeLookup.server.ts"
import { readPortal } from "./adapters/server/connectionPortals.server"
import { directory, manageOrganizations } from "./adapters/server/directory.server"
import { guestApi, manageGuests } from "./adapters/server/guest.server"
import { apiProblem, failed, conflict, forbidden, problem as error } from "./adapters/server/http.server"
import { media } from "./adapters/server/media.server"
import { patchResources } from "./adapters/server/organizationController.server"
import { organizationRepository, workspaceScope } from "./adapters/server/organizationRepository.server"
import { organizationResources } from "./adapters/server/organizationResources.server"
import { organizationRoutes, readScope } from "./adapters/server/organizationRoutes.server"
import { issueToken, resolveToken } from "./adapters/server/organizationTokens.server"
import { reportLinks, readReport } from "./adapters/server/reportLinks.server"
import { review } from "./adapters/server/reviewController.server"
import schema from "./adapters/server/schema.sql?raw"
import { authorize, sandbox } from "./adapters/server/simulation.server.ts"
import { simulationRoutes } from "./adapters/server/simulationRoutes.server.ts"
import { readSite } from "./adapters/server/websiteImport.server"
import { unchangedWorkspace, workspaceRefresh, workspaceTag } from "./adapters/server/workspaceValidator.server"
import { hash } from "./application/deliveryPolicy.ts"
import { OrganizationService } from "./application/organization"
import { canManage } from "./domain/identity"

let ready = false

export async function api(request: Request, bindings: Bindings) {
  const url = new URL(request.url)
  const resource = url.pathname.startsWith("/api/organizations/")
  const local = ["127.0.0.1", "localhost"].includes(url.hostname)

  if (import.meta.env.DEV && !local) {
    return forbidden()
  }

  const env = local ? sandbox(bindings) : bindings

  if (!env.BETTER_AUTH_SECRET || !env.DB) {
    if (resource) {
      return apiProblem(503, "unavailable", "Service unavailable.")
    }

    return error("Missing bindings", 503)
  }

  if (!local && (!env.BETTER_AUTH_URL || url.origin !== env.BETTER_AUTH_URL)) {
    return error("Set the application URL", 503)
  }

  if (!ready) {
    await env.DB.batch(
      schema
        .trim()
        .split(";")
        .filter((s) => s.trim())
        .map((s) => env.DB.prepare(s.trim()))
    )
    ready = true
  }

  if (url.pathname === "/api/auth-status") {
    return Response.json({ email: !!(env.MAIL_FROM && env.RESEND_API_KEY), local })
  }

  if (
    import.meta.env.DEV &&
    local &&
    url.pathname === "/api/local/delivery-runs" &&
    request.method === "POST" &&
    request.headers.get("Origin") === url.origin &&
    request.headers.get("X-Outstand-Local") === "simulate"
  ) {
    return Response.json(await background(env.DB))
  }

  const provider = auth(env, url.origin)

  if (url.pathname.startsWith("/api/auth/")) {
    if (
      !local &&
      (!env.MAIL_FROM || !env.RESEND_API_KEY) &&
      ["/api/auth/sign-up/email", "/api/auth/request-password-reset", "/api/auth/send-verification-email"].includes(
        url.pathname
      )
    ) {
      return error("Email delivery isn’t configured.", 503)
    }

    return provider.handler(request)
  }

  const bearer = local && url.pathname.startsWith("/api/organizations/") ? request.headers.get("Authorization") : null
  const token = bearer ? await resolveToken(env.DB, bearer) : undefined

  if (bearer !== null && !token) {
    return apiProblem(401, "unauthorized", "Sign in required.")
  }

  if (!token && request.method !== "GET" && request.headers.get("Origin") !== url.origin) {
    if (resource) {
      return apiProblem(403, "invalid_origin", "Invalid origin.")
    }

    return error("Invalid origin", 403)
  }

  if (import.meta.env.DEV && local && request.method === "POST" && url.pathname === "/api/local/authorizations") {
    return authorize(env.DB, request)
  }

  if (url.pathname.startsWith("/api/guest/")) {
    return local ? guestApi(request, env) : forbidden()
  }

  if (url.pathname === "/api/connect") {
    return readPortal(request, env)
  }

  const current = token ?? (await provider.api.getSession({ headers: request.headers }))

  if (url.pathname === "/api/shared-report") {
    return local && request.method === "POST" ? readReport(request, env, current?.user.id) : forbidden()
  }

  const demo = !current

  if (!local && current && !("emailVerified" in current.user && current.user.emailVerified)) {
    return forbidden()
  }

  if (demo && (!local || url.pathname === "/api/connections")) {
    return error("Sign in required", 401)
  }

  const key = request.headers.get("Cookie")?.match(/(?:^|;\s*)outstand_demo=([a-f0-9-]{36})(?:;|$)/)?.[1]

  if (resource && demo && !key) {
    return apiProblem(401, "unauthorized", "Sign in required.")
  }

  const openAgency =
    url.pathname === "/api/sample" && request.method === "POST" && url.searchParams.get("open") === "agency"

  if (demo && !key && request.method !== "GET" && !openAgency) {
    return error("Open the sample first", 401)
  }

  const cookie = key ?? crypto.randomUUID()
  const preview = demo && /(?:^|;\s*)outstand_preview=1(?:;|$)/.test(request.headers.get("Cookie") ?? "")

  const user = current
    ? { id: current.user.id, email: current.user.email, name: current.user.name, session: current.session.id }
    : undefined

  const context = user ? await directory(env.DB, user) : undefined
  const actor = context?.session

  if (current && !actor) {
    return forbidden()
  }

  if (token || request.method !== "GET" || ["/api/connections", "/api/organizations"].includes(url.pathname)) {
    if ((token?.scope ?? request.headers.get("X-Outstand-Scope") ?? "") !== (actor ? scopeKey(actor) : "")) {
      if (resource) {
        return apiProblem(token ? 403 : 409, "scope_changed", "Organization access changed.")
      }

      return conflict()
    }
  }

  if (local && url.pathname === "/api/organization-tokens" && request.method === "POST" && actor && user) {
    return issueToken(env.DB, user.session, scopeKey(actor))
  }

  if (url.pathname === "/api/organizations") {
    return context && user ? manageOrganizations(request, env.DB, user, context) : forbidden()
  }

  const organizationId = actor?.organizationId ?? (preview ? "agency:" : "demo:") + cookie
  const headers = new Headers({ "cache-control": "private, no-store" })

  if (demo && !key) {
    headers.set("Set-Cookie", "outstand_demo=" + cookie + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000")
  }

  if (url.pathname === "/api/sample" && request.method === "POST") {
    if (!demo) {
      return error("Samples are only available outside signed-in organizations.", 403)
    }

    headers.append(
      "Set-Cookie",
      "outstand_preview=" +
        (preview && !openAgency ? "0" : "1") +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000"
    )

    return new Response(null, { status: 204, headers })
  }

  if (
    request.method !== "GET" &&
    url.pathname.startsWith("/api/organizations/") &&
    preview !== (request.headers.get("X-Outstand-Preview") === "1")
  ) {
    return apiProblem(409, "scope_changed", "Workspace changed in another tab.")
  }

  const db = env.DB

  if (import.meta.env.DEV && local && url.pathname.startsWith("/api/local/")) {
    const sampleMail =
      demo &&
      !!key &&
      url.pathname === "/api/local/mail" &&
      request.method === "GET" &&
      preview === (request.headers.get("X-Outstand-Preview") === "1")

    if ((!sampleMail && actor?.role !== "Owner") || request.headers.get("X-Outstand-Local") !== "simulate") {
      return forbidden()
    }

    return simulationRoutes(request, db, organizationId, actor?.user)
  }

  const opening = url.pathname === "/api/organization" && request.method === "GET"
  const scope = opening && actor ? workspaceScope : undefined

  const repository = organizationRepository(
    db,
    organizationId,
    actor,
    request.method === "GET" && resource ? readScope(url) : scope
  )

  const resources = organizationResources(db, organizationId, actor?.role === "Member" ? actor.workspaceId : undefined)
  const connected = !demo && canManage(actor) && !!env.ZERNIO_API_KEY

  const service = new OrganizationService(
    repository,
    resources,
    () => new Date(),
    activityTargets,
    actor && user ? { actor, name: user.name, email: user.email } : undefined
  )

  if (opening) {
    const account = {
      session: actor,
      sampleId: demo ? await hash(organizationId) : undefined,
      choices: context?.choices ?? [],
      demo,
      preview,
      email: current?.user.email ?? "",
      connected
    }

    const tag = request.headers.get("If-None-Match")

    if (tag && (await unchangedWorkspace(db, resources, account, tag))) {
      headers.set("ETag", tag)

      return new Response(null, { status: 304, headers })
    }

    const state = await service.open()
    const document = await service.read(state.document)
    const due = local ? service.nextReminderAt(state) : 0
    headers.set("ETag", await workspaceTag(account, state.revision, document.accounts, due, document.paidMetrics))

    const result = await workspaceRefresh(
      db,
      account,
      tag,
      request.headers.get("X-Outstand-Base"),
      state.revision,
      document
    )

    return Response.json(
      { ...account, revision: state.revision, ...result, remindersDue: !!due && due <= Date.now() },
      { headers }
    )
  }

  const state = await service.open()

  if (
    url.pathname === "/api/advertising" &&
    import.meta.env.DEV &&
    local &&
    request.method === "POST" &&
    preview === (request.headers.get("X-Outstand-Preview") === "1")
  ) {
    return advertisingRoute(request, db, organizationId, actor, state.revision, service.project(state.document))
  }

  const patch =
    /^\/api\/organizations\/([^/]+)(?:\/(workspaces|posts|reports|media|conversations|metrics|accounts|alerts|preferences|events|profile))?$/.exec(
      url.pathname
    )

  if (request.method === "PATCH" && patch && patch[1] === (actor?.organizationId ?? "sample")) {
    return patchResources(patch[2] ?? "", request, service, state, service.project(state.document), demo)
  }

  if (url.pathname.startsWith("/api/organizations/")) {
    return local
      ? organizationRoutes(request, service, state, {
          actor,
          headers,
          db,
          organizationId,
          user,
          simulation: env.simulation ? { origin: url.origin, secret: env.BETTER_AUTH_SECRET } : undefined
        })
      : forbidden()
  }

  if (url.pathname === "/api/reminder-runs") {
    if (
      !local ||
      !canManage(actor) ||
      request.method !== "POST" ||
      preview !== (request.headers.get("X-Outstand-Preview") === "1")
    ) {
      return forbidden()
    }

    const updated = await service.checkReminders(state)

    return Response.json({ revision: updated.revision, document: await service.read(updated.document) }, { headers })
  }

  const visible = service.project(state.document)

  if (url.pathname === "/api/compose") {
    if (
      request.method !== "POST" ||
      actor?.access === "Reviewer" ||
      preview !== (request.headers.get("X-Outstand-Preview") === "1")
    ) {
      return forbidden()
    }

    return composeLookup(request, env, await service.read(state.document))
  }

  if (url.pathname === "/api/guest-links") {
    if (
      !local ||
      request.method !== "POST" ||
      !canManage(actor) ||
      preview !== (request.headers.get("X-Outstand-Preview") === "1")
    ) {
      return forbidden()
    }

    return manageGuests(request, env, organizationId, visible, state.revision)
  }

  if (
    url.pathname === "/api/report-links" ||
    url.pathname === "/api/report-runs" ||
    (import.meta.env.DEV && url.pathname === "/api/report-test")
  ) {
    if (
      !local ||
      !canManage(actor) ||
      request.method !== "POST" ||
      preview !== (request.headers.get("X-Outstand-Preview") === "1")
    ) {
      return forbidden()
    }

    if (url.pathname === "/api/report-test") {
      const { previewReport } = await import("./adapters/server/reportMail.server.ts")

      return previewReport(request, db, organizationId, visible, state.revision)
    }

    if (url.pathname === "/api/report-links") {
      return reportLinks(request, env, organizationId, visible, state.revision)
    }

    const parsed = await request.json<{ revision?: number }>().catch(() => null)
    const result = await service.prepareReports(state, parsed?.revision ?? -1)

    return "failure" in result ? failed(result) : Response.json(result, { headers })
  }

  if (url.pathname === "/api/metric-imports") {
    if (
      !demo ||
      !local ||
      request.method !== "POST" ||
      preview !== (request.headers.get("X-Outstand-Preview") === "1")
    ) {
      return forbidden()
    }

    const { refreshAnalytics } = await import("./adapters/server/analytics.server")

    return refreshAnalytics(request, repository, state)
  }

  if (url.pathname === "/api/review-decisions") {
    return actor && user ? review(request, repository, state, actor, user.name, user.email) : forbidden()
  }

  if (url.pathname === "/api/media" || url.pathname.startsWith("/api/media/")) {
    const workspaceId = url.searchParams.get("workspaceId") ?? ""

    if (
      actor &&
      request.method === "POST" &&
      (actor.access === "Reviewer" || !visible.workspaces.some((c) => c.id === workspaceId))
    ) {
      return forbidden()
    }

    if (actor?.role === "Member" && request.method === "GET" && !visible.media.some((m) => m.src === url.pathname)) {
      return forbidden()
    }

    return media(request, db, organizationId, headers, workspaceId)
  }

  if (url.pathname === "/api/connection-email") {
    if (request.method !== "POST" || (!demo && !connected)) {
      return forbidden()
    }

    const { connectionEmail } = await import("./adapters/server/connectionEmail.server")

    return connectionEmail(request, organizationId, env, visible, demo)
  }

  if (url.pathname === "/api/site" && request.method === "POST") {
    if (demo || !canManage(actor) || !env.FIRECRAWL_API_KEY || !local) {
      return error("Sign in to use website import locally.", 403)
    }

    return readSite(request, env)
  }

  if (url.pathname === "/api/connections") {
    if (!connected) {
      return error("Zernio is not enabled for this organization", 403)
    }

    return connections(request, organizationId, env, visible)
  }

  if (url.pathname !== "/api/organization") {
    return error("Unknown route", 404)
  }

  headers.set("Allow", "GET")

  return new Response(null, { headers, status: 405 })
}
