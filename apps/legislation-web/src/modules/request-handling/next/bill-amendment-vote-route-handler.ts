import type { LegislationDatabase } from "@repo/legislation-core/database/database"
import type { DatabaseQueryObserver } from "../../../services/sentry/databaseQueryTelemetry"
import {
  assertBillRelatedParentExists,
  listBillRelatedBills
} from "../../legislation/persistence/queries/bill-related-read"
import { listBillTextSections } from "../../legislation/persistence/queries/bill-text-read"
import { listBillTimeline } from "../../legislation/persistence/queries/bill-timeline-read"
import { getChangeEvent, listChangeFeed } from "../../legislation/persistence/queries/change-feed-reads"
import { assertBillExists, listBillDocuments } from "../../legislation/persistence/queries/document-reads"
import { getNextLegislationApplication } from "../../legislation/runtime/runtime"
import { createAmendmentReadRepository } from "../api/amendment-read-repository"
import { createAmendmentReadApiHandler } from "../api/amendment-read-routes"
import { createBillDetailReadRepository } from "../api/bill-detail-read-repository"
import { createBillDetailReadApiHandler } from "../api/bill-detail-read-routes"
import { createBillRelatedReadApiHandler } from "../api/bill-related-read-routes"
import { createBillTextReadApiHandler } from "../api/bill-text-read-routes"
import { createBillTimelineReadApiHandler } from "../api/bill-timeline-read-routes"
import { createChangeFeedApiHandler } from "../api/change-feed-routes"
import { createCoreReadApiHandler, type CoreReadQueryApi } from "../api/core-read"
import { createDocumentReadApiHandler } from "../api/document-read-routes"
import { createCompositeHttpApiHandler, type HttpApiHandler } from "../api/http"
import { createVoteReadRepository } from "../api/vote-read-repository"
import { createVoteReadApiHandler } from "../api/vote-read-routes"
import { executeAuthenticatedApiRequest } from "./authenticated-api-request"

type BillAmendmentVoteRouteApplication = Readonly<{
  config: Readonly<{ server: Readonly<{ publicApiBaseUrl: string | undefined }> }>
  database: LegislationDatabase
  observeDatabaseQuery: DatabaseQueryObserver
  queryService: CoreReadQueryApi
}>

type NextHttpApiExecutor = (request: Request, handler: HttpApiHandler) => Promise<Response>

export type BillAmendmentVoteRequestHandlerDependencies = Readonly<{
  createHandler: () => HttpApiHandler
  execute: NextHttpApiExecutor
}>

let billAmendmentVoteHandler: HttpApiHandler | undefined

/**
 * Handles bills, amendments, and votes routes. Other API routes remain
 * unhandled by this request handler.
 */
export async function handleBillAmendmentVoteRequest(request: Request): Promise<Response> {
  billAmendmentVoteHandler ??= createBillAmendmentVoteHttpApiHandler(getNextLegislationApplication())

  return await executeAuthenticatedApiRequest(request, billAmendmentVoteHandler)
}

export function createBillAmendmentVoteRequestHandler(
  dependencies: BillAmendmentVoteRequestHandlerDependencies
): (request: Request) => Promise<Response> {
  let handler: HttpApiHandler | undefined

  return async (request) => {
    handler ??= dependencies.createHandler()

    return await dependencies.execute(request, handler)
  }
}

export function createBillAmendmentVoteHttpApiHandler(application: BillAmendmentVoteRouteApplication): HttpApiHandler {
  const options = { apiBaseUrl: requiredPublicApiBaseUrl(application) }
  const database = application.database

  return rejectTrailingSlashApiPaths(
    createCompositeHttpApiHandler([
      restrictToRoutes(createCoreReadApiHandler(application.queryService, options), isBillCollectionRoute),
      restrictToRoutes(
        createBillDetailReadApiHandler(createBillDetailReadRepository(database, options.apiBaseUrl)),
        isBillDetailRoute
      ),
      restrictToRoutes(
        createAmendmentReadApiHandler(createAmendmentReadRepository(database, options.apiBaseUrl)),
        isAmendmentRoute
      ),
      restrictToRoutes(createVoteReadApiHandler(createVoteReadRepository(database), options), isVoteRoute),
      restrictToRoutes(
        createDocumentReadApiHandler(
          {
            assertBillExists: async (billId) => await assertBillExists(database, billId),
            getDocumentDetail: unavailableDocumentRead,
            getDocumentSection: unavailableDocumentRead,
            listBillDocuments: async (input) => await listBillDocuments(database, input),
            listDocumentSections: unavailableDocumentRead
          },
          options
        ),
        isBillDocumentRoute
      ),
      restrictToRoutes(
        createChangeFeedApiHandler(
          {
            assertBillExists: async (billId) => await assertBillExists(database, billId),
            getChange: async (changeId) => await getChangeEvent(database, changeId),
            listChanges: async (input) => await listChangeFeed(database, input)
          },
          options
        ),
        isBillChangeRoute
      ),
      restrictToRoutes(
        createBillTextReadApiHandler(
          {
            assertBillExists: async (billId) => await assertBillExists(database, billId),
            listBillTextSections: async (input) => await listBillTextSections(database, input)
          },
          options
        ),
        isBillSectionRoute
      ),
      restrictToRoutes(
        createBillRelatedReadApiHandler(
          {
            assertBillExists: async (billId) => await assertBillRelatedParentExists(database, billId),
            listBillRelatedBills: async (input) => await listBillRelatedBills(database, input)
          },
          options
        ),
        isBillRelatedRoute
      ),
      restrictToRoutes(
        createBillTimelineReadApiHandler(
          {
            assertBillTimelineParentExists: async (billId) => await assertBillExists(database, billId),
            listBillTimeline: async (input) =>
              await application.observeDatabaseQuery(
                { name: "bill.timeline", pool: "canonical", revision: 1 },
                async () => await listBillTimeline(database, input)
              )
          },
          options
        ),
        isBillTimelineRoute
      )
    ])
  )
}

function requiredPublicApiBaseUrl(application: BillAmendmentVoteRouteApplication): string {
  const value = application.config.server.publicApiBaseUrl

  if (value === undefined) {
    throw new Error("LEGISLATION_PUBLIC_API_BASE_URL is required for Next API routes")
  }

  return value
}

async function unavailableDocumentRead(): Promise<never> {
  throw new Error("This handler does not compose top-level document reads")
}

function restrictToRoutes(
  handler: HttpApiHandler,
  matches: (request: Readonly<{ method?: string; url?: string }>) => boolean
): HttpApiHandler {
  return async (request, response) => (matches(request) ? await handler(request, response) : false)
}

function rejectTrailingSlashApiPaths(handler: HttpApiHandler): HttpApiHandler {
  return async (request, response) => (isTrailingSlashApiPath(request) ? false : await handler(request, response))
}

function isBillCollectionRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  return request.method === "GET" && requestPathname(request) === "/api/bills"
}

function isBillDetailRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  const segments = requestPathSegments(request)

  if (request.method === "POST") {
    return segments.length === 4 && segments[1] === "api" && segments[2] === "bills" && segments[3] === "batch"
  }

  return (
    request.method === "GET" &&
    segments[1] === "api" &&
    segments[2] === "bills" &&
    ((segments.length === 4 && hasDynamicRouteId(segments[3])) ||
      (segments.length === 5 && hasDynamicRouteId(segments[3]) && segments[4] === "votes"))
  )
}

function isAmendmentRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  const segments = requestPathSegments(request)

  if (request.method === "POST") {
    return (
      (segments.length === 4 && segments[1] === "api" && segments[2] === "amendments" && segments[3] === "batch") ||
      (segments.length === 5 &&
        segments[1] === "api" &&
        segments[2] === "bills" &&
        segments[3] === "amendments" &&
        segments[4] === "batch")
    )
  }

  return (
    request.method === "GET" &&
    segments[1] === "api" &&
    ((segments.length === 3 && segments[2] === "amendments") ||
      (segments.length === 4 && segments[2] === "amendments" && hasDynamicRouteId(segments[3])) ||
      (segments.length === 5 &&
        segments[2] === "bills" &&
        hasDynamicRouteId(segments[3]) &&
        segments[4] === "amendments"))
  )
}

function isVoteRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  const segments = requestPathSegments(request)

  if (request.method === "POST") {
    return segments.length === 4 && segments[1] === "api" && segments[2] === "votes" && segments[3] === "batch"
  }

  return (
    request.method === "GET" &&
    segments[1] === "api" &&
    segments[2] === "votes" &&
    (segments.length === 3 ||
      (segments.length === 4 && hasDynamicRouteId(segments[3])) ||
      (segments.length === 5 && hasDynamicRouteId(segments[3]) && segments[4] === "positions"))
  )
}

function isBillDocumentRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  return isNamedBillChildRoute(request, "documents")
}

function isBillChangeRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  return isNamedBillChildRoute(request, "changes")
}

function isBillSectionRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  return isNamedBillChildRoute(request, "sections")
}

function isBillRelatedRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  return isNamedBillChildRoute(request, "related")
}

function isBillTimelineRoute(request: Readonly<{ method?: string; url?: string }>): boolean {
  return isNamedBillChildRoute(request, "timeline")
}

function isNamedBillChildRoute(request: Readonly<{ method?: string; url?: string }>, child: string): boolean {
  const segments = requestPathSegments(request)

  return (
    request.method === "GET" &&
    segments.length === 5 &&
    segments[1] === "api" &&
    segments[2] === "bills" &&
    hasDynamicRouteId(segments[3]) &&
    segments[4] === child
  )
}

function hasDynamicRouteId(value: string | undefined): value is string {
  if (value === undefined || value.length === 0) {
    return false
  }

  try {
    return decodeURIComponent(value) !== "batch"
  } catch {
    // Delegate malformed escapes to the route handler so it can return the
    // canonical invalid-request envelope instead of a framework error.
    return true
  }
}

function requestPathSegments(request: Readonly<{ url?: string }>): readonly string[] {
  return requestPathname(request).split("/")
}

function isTrailingSlashApiPath(request: Readonly<{ url?: string }>): boolean {
  const pathname = requestPathname(request)

  return pathname.startsWith("/api/") && pathname.endsWith("/")
}

function requestPathname(request: Readonly<{ url?: string }>): string {
  const value = request.url ?? ""
  const queryStart = value.indexOf("?")

  return queryStart === -1 ? value : value.slice(0, queryStart)
}
