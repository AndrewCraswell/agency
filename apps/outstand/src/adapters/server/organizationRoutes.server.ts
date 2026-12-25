import { eq, and, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { hash, resourceId } from "../../application/deliveryPolicy.ts"
import { draftChanges, editDraft } from "../../application/editDraft.ts"
import type { OrganizationService } from "../../application/organization"
import { plannedPosts, postDetails, queues, reviewSummary, weekSummary } from "../../application/organizationQueries.ts"
import type { Snapshot } from "../../application/ports"
import { deliveries } from "../../db/schema.ts"
import type { Identity } from "../../domain/identity"
import { collections, type Organization } from "../../domain/model.ts"
import { commandRoutes } from "./commandRoutes.server.ts"
import { apiProblem } from "./http.server.ts"
import type { ReadScope } from "./organizationRepository.server.ts"
import { pagination, slicePage } from "./pagination.server.ts"

const workspaceFilter = z.strictObject({ workspaceId: resourceId.optional() })

const posts = workspaceFilter
  .extend({ ...pagination, from: z.iso.date(), until: z.iso.date() })
  .refine((q) => q.from < q.until)

const reviews = z.strictObject({ ...pagination, queue: z.enum(queues).optional(), accountId: resourceId.optional() })

export function readScope(url: URL): ReadScope {
  const [, resource, id] = url.pathname.match(/^\/api\/organizations\/[^/]+\/([^/]+)(?:\/([^/]+))?/) ?? []
  const needed = new Set(["workspaces", resource])

  if (resource === "reviews" || resource === "weekly-plans" || resource === "posts") {
    needed.add("posts")
    needed.add("accounts")
    needed.add("media")
  }

  if (resource === "connection-requests" || resource === "workspaces") {
    needed.add("accounts")
  }

  const selected = collections.filter((k) => needed.has(k))
  const from = url.searchParams.get("from")
  const until = url.searchParams.get("until")

  return { selected, resource, id, from, until, workspaceId: url.searchParams.get("workspaceId") || undefined }
}

export type Access = {
  simulation?: { origin: string; secret: string }
  actor?: Identity
  headers: Headers
  db: D1Database
  organizationId: string
  user?: { name: string; email: string }
}

function collectionRows(view: Organization, name: string): Organization[(typeof collections)[number]][number][] {
  const collection = collections.find((item) => item === name)

  return collection ? view[collection] : []
}

export async function organizationRoutes(
  request: Request,
  service: OrganizationService,
  state: Snapshot,
  access: Access
) {
  const { actor, headers } = access
  const url = new URL(request.url)
  const params = Object.fromEntries(url.searchParams)

  const [, organizationId, resource, id] =
    /^\/api\/organizations\/([^/]+)\/(weekly-plans|posts|reviews|workspaces|accounts|media|reports|conversations|alerts|metrics)(?:\/([^/]+))?$/.exec(
      url.pathname
    ) ?? []

  const canEdit = resource === "posts" && !!id
  const tag = async (body: Awaited<ReturnType<typeof postDetails>>) => '"' + (await hash(JSON.stringify(body))) + '"'

  function issue(status: number, code: string, title: string) {
    return apiProblem(status, code, title, headers)
  }

  function missing() {
    return issue(404, "not_found", "Resource not found.")
  }

  function invalid() {
    return issue(400, "invalid_query", "Check the query parameters.")
  }

  if (!resource) {
    return commandRoutes(request, service, state, access)
  }

  if (organizationId !== (actor?.organizationId ?? "sample") || (id && !resourceId.safeParse(id).success)) {
    return missing()
  }

  if (request.method !== "GET" && !(canEdit && request.method === "PATCH")) {
    headers.set("Allow", canEdit ? "GET, PATCH" : "GET")

    return issue(405, "method_not_allowed", "Method not allowed.")
  }

  if (Object.keys(params).length !== url.searchParams.size) {
    return invalid()
  }

  if (resource === "weekly-plans") {
    const parsed = workspaceFilter.safeParse(params)

    if (!parsed.success || !id || !z.iso.date().safeParse(id).success) {
      return invalid()
    }

    const view = service.project(state.document)

    if (parsed.data.workspaceId && !view.workspaces.some((c) => c.id === parsed.data.workspaceId)) {
      return missing()
    }

    return Response.json(weekSummary(view, id, parsed.data.workspaceId), { headers })
  }

  const view =
    resource === "reviews" || resource === "posts"
      ? await service.resourcesForApi(state.document)
      : await service.read(state.document)

  if (resource !== "reviews" && resource !== "posts") {
    const query = workspaceFilter.extend(pagination).safeParse(params)

    if (!query.success || (id && url.search)) {
      return invalid()
    }

    const rows = collectionRows(view, resource).filter(
      (row) => !query.data.workspaceId || ("workspaceId" in row ? row.workspaceId : row.id) === query.data.workspaceId
    )

    if (id) {
      const item = rows.find((r) => r.id === id)

      return item ? Response.json(item, { headers }) : missing()
    }

    return slicePage(access, url, rows, query.data, (item) => item)
  }

  if (resource === "reviews") {
    const parsed = reviews.safeParse(params)

    if (!parsed.success || (id && url.search)) {
      return invalid()
    }

    const { counts, rows } = await reviewSummary(view, state.document, actor, parsed.data.accountId, parsed.data.queue)

    if (!id) {
      return slicePage(access, url, rows, parsed.data, (item) => item, counts)
    }

    const item = rows.find((r) => r.id === id)

    return item ? Response.json(item, { headers }) : missing()
  }

  if (!id) {
    const parsed = posts.safeParse(params)

    if (!parsed.success) {
      return invalid()
    }

    return slicePage(access, url, plannedPosts(view, parsed.data), parsed.data, (p) =>
      postDetails(
        p,
        view.accounts,
        state.document.posts.find((row) => row.id === p.id)
      )
    )
  }

  if (url.search) {
    return invalid()
  }

  const post = view.posts.find((item) => item.id === id)

  if (!post) {
    return missing()
  }

  const details = await postDetails(
    post,
    view.accounts,
    state.document.posts.find((row) => row.id === post.id)
  )

  const currentTag = await tag(details)
  headers.set("Accept-Patch", "application/merge-patch+json")

  if (request.method === "GET") {
    if (!actor || actor.access !== "Reviewer") {
      const job = await drizzle(access.db)
        .select({ publication: deliveries.publication })
        .from(deliveries)
        .where(
          and(
            eq(deliveries.organizationId, access.organizationId),
            eq(deliveries.post, post.id),
            eq(deliveries.workspaceId, post.workspaceId)
          )
        )
        .orderBy(sql`rowid DESC`)
        .limit(1)
        .get()

      if (job) {
        headers.set(
          "Link",
          "</api/organizations/" + organizationId + "/publications/" + job.publication + '>; rel="related"'
        )
      }
    }

    headers.set("ETag", currentTag)

    return Response.json(details, { headers })
  }

  if (actor?.access === "Reviewer") {
    return issue(403, "forbidden", "You can’t edit this post.")
  }

  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/merge-patch+json") {
    return issue(415, "unsupported_media_type", "Use a JSON merge patch.")
  }

  const expected = request.headers.get("If-Match")

  if (!expected) {
    return issue(428, "precondition_required", "Include the current post version.")
  }

  if (expected !== currentTag) {
    return issue(412, "stale_post", "Reload the current post.")
  }

  if (post.status !== "Draft") {
    return issue(409, "not_draft", "Only drafts can be edited here.")
  }

  const raw = await request.text()

  if (raw.length > 400000) {
    return issue(413, "too_large", "Post is too large.")
  }

  let value: unknown

  try {
    value = JSON.parse(raw)
  } catch {
    return issue(400, "invalid_json", "Check the JSON body.")
  }

  const parsed = draftChanges.safeParse(value)

  if (!parsed.success) {
    return issue(422, "invalid_patch", "Check the draft fields.")
  }

  const result = await editDraft(service, state, id, parsed.data)

  if ("failure" in result) {
    if (result.failure === "conflict") {
      return issue(412, "stale_post", "Reload the current post.")
    }

    if (result.failure === "forbidden") {
      return issue(403, "forbidden", "You can’t edit this post.")
    }

    return issue(422, "invalid_patch", result.message ?? "Check the draft fields.")
  }

  const updated = await postDetails(result.post, view.accounts)
  headers.set("ETag", await tag(updated))

  return Response.json(updated, { headers })
}
