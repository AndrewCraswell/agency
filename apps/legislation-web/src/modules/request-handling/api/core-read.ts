import type { IncomingMessage, ServerResponse } from "node:http"
import { LegislationError } from "@repo/legislation-core/domain/errors"
import { isDataObject } from "@repo/legislation-core/input"
import { isBoolean, isNumber, isString } from "es-toolkit"
import type { BillBrowseInput, EntityLookup, SupportingMaterialSearchInput } from "../../legislation/query-service"
import {
  projectBillSummaryRead,
  projectDocumentSectionRead,
  projectSupportingMaterialDetailRead,
  projectSupportingMaterialSectionRead,
  projectSupportingMaterialSummaryRead,
  toProjectionLegislationError
} from "./canonical-read"
import type {
  BillSummaryRead,
  DocumentSectionRead,
  SupportingMaterialDetailRead,
  SupportingMaterialRead,
  SupportingMaterialSectionRead
} from "./canonical-read"
import {
  assertAllowedQueryParameters,
  apiPage,
  apiResource,
  queryInteger,
  queryOptionalDate,
  queryOptionalIsoDate,
  queryOptionalString,
  requestUrl,
  sendApiError,
  sendApiJson,
  type HttpApiHandler
} from "./http"

export interface CoreReadQueryApi {
  getSupportingMaterial: (input: EntityLookup) => Promise<Readonly<{ material: unknown }>>
  getSupportingMaterialSection?: (
    input: Readonly<{ materialId: string; sectionId: string }>
  ) => Promise<SupportingMaterialSectionRead>
  getDocumentSection?: (input: Readonly<{ documentId: string; sectionId: string }>) => Promise<DocumentSectionRead>
  getJurisdiction: (id: string) => Promise<object>
  getSession: (id: string) => Promise<object>
  browseBills: (input: BillBrowseInput) => Promise<CorePage>
  searchSupportingMaterials: (input: SupportingMaterialSearchInput) => Promise<CorePage>
}

interface CorePage<T = unknown> {
  items: readonly T[]
  nextCursor?: string
  truncated: boolean
  warnings?: readonly string[]
}

export function createCoreReadApiHandler(
  service: CoreReadQueryApi,
  options: Readonly<{ apiBaseUrl: string }> = { apiBaseUrl: "http://127.0.0.1:3100" }
): HttpApiHandler {
  return async (request, response) => {
    const url = requestUrl(request)

    if (!url.pathname.startsWith("/api/")) {
      return false
    }

    try {
      const handled = await handleCoreRequest(service, request, response, url, options.apiBaseUrl)

      return handled
    } catch (error) {
      sendApiError(request, response, toProjectionLegislationError(error))

      return true
    }
  }
}

async function handleCoreRequest(
  service: CoreReadQueryApi,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  apiBaseUrl: string
): Promise<boolean> {
  const route = routeMatch(request.method, url.pathname)

  if (route === undefined) {
    return false
  }

  assertAllowedQueryParameters(url, allowedQueryParameters(route.name))

  switch (route.name) {
    case "listBills": {
      const limit = queryInteger(url, "limit", 20)

      const page = await service.browseBills(
        billBrowseInput(
          url,
          limit,
          {
            jurisdictionId: queryOptionalString(url, "jurisdictionId"),
            sessionId: queryOptionalString(url, "sessionId")
          },
          { includeGlobalFilters: true }
        )
      )

      sendApiJson(response, 200, apiPage(request, projectBillPage(page, apiBaseUrl), limit))

      return true
    }

    case "listJurisdictionBills": {
      await service.getJurisdiction(route.jurisdictionId)
      const limit = queryInteger(url, "limit", 20)
      const page = await service.browseBills(billBrowseInput(url, limit, { jurisdictionId: route.jurisdictionId }))
      sendApiJson(response, 200, apiPage(request, projectBillPage(page, apiBaseUrl), limit))

      return true
    }

    case "listSessionBills": {
      await service.getSession(route.sessionId)
      const limit = queryInteger(url, "limit", 20)
      const page = await service.browseBills(billBrowseInput(url, limit, { sessionId: route.sessionId }))
      sendApiJson(response, 200, apiPage(request, projectBillPage(page, apiBaseUrl), limit))

      return true
    }

    case "listSupportingMaterials": {
      const limit = queryInteger(url, "limit", 20)
      const { documentFrom, documentTo } = querySupportingMaterialDateRange(url)

      const page = await service.searchSupportingMaterials({
        amendmentId: queryOptionalString(url, "amendmentId"),
        billId: queryOptionalString(url, "billId"),
        classification: queryOptionalString(url, "classification"),
        cursor: queryOptionalString(url, "cursor"),
        documentFrom,
        documentTo,
        eventId: queryOptionalString(url, "meetingId"),
        jurisdictionId: queryOptionalString(url, "jurisdictionId"),
        limit,
        mode: "lexical",
        organizationId: queryOptionalString(url, "organizationId"),
        processingStatus: querySupportingMaterialProcessingStatus(url),
        sort: supportingMaterialSort(queryOptionalString(url, "sort") ?? "document-desc")
      })

      sendApiJson(response, 200, apiPage(request, projectSupportingMaterialPage(page, apiBaseUrl), limit))

      return true
    }

    case "getSupportingMaterial": {
      const result = await service.getSupportingMaterial({ id: route.materialId })
      sendApiJson(
        response,
        200,
        apiResource(
          request,
          projectSupportingMaterialDetailRead(supportingMaterialDetailRead(result.material), apiBaseUrl)
        )
      )

      return true
    }

    case "getDocumentSection": {
      if (service.getDocumentSection === undefined) {
        return false
      }

      const data = await service.getDocumentSection({ documentId: route.documentId, sectionId: route.sectionId })
      sendApiJson(response, 200, apiResource(request, projectDocumentSectionRead(data, apiBaseUrl)))

      return true
    }

    case "getSupportingMaterialSection": {
      if (service.getSupportingMaterialSection === undefined) {
        return false
      }

      const data = await service.getSupportingMaterialSection({
        materialId: route.materialId,
        sectionId: route.sectionId
      })

      sendApiJson(response, 200, apiResource(request, projectSupportingMaterialSectionRead(data, apiBaseUrl)))

      return true
    }
  }
}

function projectBillPage(page: CorePage, apiBaseUrl: string): CorePage {
  return { ...page, items: page.items.map((item) => projectBillSummaryRead(billSummaryRead(item), apiBaseUrl)) }
}

function projectSupportingMaterialPage(page: CorePage, apiBaseUrl: string): CorePage {
  return {
    ...page,
    items: page.items.map((item) => projectSupportingMaterialSummaryRead(supportingMaterialRead(item), apiBaseUrl))
  }
}

function billSummaryRead<Input>(value: Input): BillSummaryRead {
  if (!isBillSummaryRead(value)) {
    throw new LegislationError(
      "unprocessable",
      "The record cannot be returned because its canonical provenance is incomplete"
    )
  }

  return value
}

function isBillSummaryRead<Input>(value: Input): value is Input & BillSummaryRead {
  if (!isDataObject(value)) {
    return false
  }

  return (
    "classification" in value &&
    "createdAt" in value &&
    "id" in value &&
    "identifier" in value &&
    "introducedAt" in value &&
    "jurisdictionId" in value &&
    "latestActionAt" in value &&
    "sessionId" in value &&
    "status" in value &&
    "sourceUrl" in value &&
    "subjects" in value &&
    "title" in value &&
    "updatedAt" in value &&
    isStringArray(value.classification) &&
    isDateValue(value.createdAt) &&
    isString(value.id) &&
    isString(value.identifier) &&
    isNullableDateValue(value.introducedAt) &&
    isString(value.jurisdictionId) &&
    isNullableDateValue(value.latestActionAt) &&
    isString(value.sessionId) &&
    (isString(value.status) || value.status === null) &&
    isString(value.sourceUrl) &&
    isStringArray(value.subjects) &&
    isString(value.title) &&
    isDateValue(value.updatedAt) &&
    (!("upstreamIds" in value) || value.upstreamIds === undefined || isStringRecord(value.upstreamIds))
  )
}

function supportingMaterialRead<Input>(value: Input): SupportingMaterialRead {
  if (!isSupportingMaterialRead(value)) {
    throw new LegislationError(
      "unprocessable",
      "The supporting material cannot be returned because its canonical facts are incomplete"
    )
  }

  return value
}

function supportingMaterialDetailRead<Input>(value: Input): SupportingMaterialDetailRead {
  if (!isSupportingMaterialDetailRead(value)) {
    throw new LegislationError(
      "unprocessable",
      "The supporting material cannot be returned because its canonical detail facts are incomplete"
    )
  }

  return value
}

/** Reuses the core read validator and canonical projector for composed reads. */
export function projectCoreSupportingMaterialDetailRead<Input>(value: Input, apiBaseUrl: string) {
  return projectSupportingMaterialDetailRead(supportingMaterialDetailRead(value), apiBaseUrl)
}

function isSupportingMaterialRead<Input>(value: Input): value is Input & SupportingMaterialRead {
  if (!isDataObject(value)) {
    return false
  }

  return (
    "amendmentIds" in value &&
    "billIds" in value &&
    "classification" in value &&
    "contentType" in value &&
    "documentDate" in value &&
    "createdAt" in value &&
    "id" in value &&
    "jurisdictionId" in value &&
    "meetingIds" in value &&
    "organizationIds" in value &&
    "processingStatus" in value &&
    "sourceUrl" in value &&
    "title" in value &&
    "updatedAt" in value &&
    isNonemptyUniqueStringArray(value.amendmentIds) &&
    isNonemptyUniqueStringArray(value.billIds) &&
    isString(value.classification) &&
    (isString(value.contentType) || value.contentType === null) &&
    isNullableDateValue(value.documentDate) &&
    isDateValue(value.createdAt) &&
    isString(value.id) &&
    isString(value.jurisdictionId) &&
    isNonemptyUniqueStringArray(value.meetingIds) &&
    isNonemptyUniqueStringArray(value.organizationIds) &&
    isString(value.processingStatus) &&
    isString(value.sourceUrl) &&
    isString(value.title) &&
    isDateValue(value.updatedAt) &&
    (!("sourceUpdatedAt" in value) ||
      value.sourceUpdatedAt === undefined ||
      isNullableDateValue(value.sourceUpdatedAt)) &&
    (!("upstreamIds" in value) || value.upstreamIds === undefined || isStringRecord(value.upstreamIds))
  )
}

function isSupportingMaterialDetailRead<Input>(value: Input): value is Input & SupportingMaterialDetailRead {
  if (!isSupportingMaterialRead(value)) {
    return false
  }

  return (
    "linksTruncated" in value &&
    "byteSize" in value &&
    "pageCount" in value &&
    "storedUrl" in value &&
    "sectionCount" in value &&
    "textCharacterCount" in value &&
    isBoolean(value.linksTruncated) &&
    value.byteSize === null &&
    value.pageCount === null &&
    value.storedUrl === null &&
    isNonnegativeSafeInteger(value.sectionCount) &&
    isNonnegativeSafeInteger(value.textCharacterCount)
  )
}

function isDateValue(value: unknown): value is Date | string {
  return value instanceof Date || isString(value)
}

function isNullableDateValue(value: unknown): value is Date | string | null {
  return value === null || isDateValue(value)
}

function isNonnegativeSafeInteger(value: unknown): value is number {
  return isNumber(value) && Number.isSafeInteger(value) && value >= 0
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => isString(item))
}

function isNonemptyUniqueStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item) => isString(item) && item.trim().length > 0) &&
    new Set(value).size === value.length
  )
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isDataObject(value) && Object.values(value).every((item) => isString(item))
}

function repeatedQueryValues(url: URL, name: string): string[] | undefined {
  const values = url.searchParams.getAll(name).map((value) => value.trim())

  if (values.length === 0) {
    return undefined
  }

  if (values.length > 25 || values.some((value) => value.length === 0)) {
    throw new LegislationError("invalid_request", `${name} must contain between 1 and 25 non-empty values`)
  }

  if (new Set(values).size !== values.length) {
    throw new LegislationError("invalid_request", `${name} values must be unique`)
  }

  return values
}

function billBrowseInput(
  url: URL,
  limit: number,
  scope: Readonly<{ jurisdictionId?: string; sessionId?: string }>,
  options: Readonly<{ includeGlobalFilters?: boolean }> = {}
): BillBrowseInput {
  const introducedFrom = queryOptionalIsoDate(url, "introducedFrom")
  const introducedTo = queryOptionalIsoDate(url, "introducedTo")

  if (introducedFrom !== undefined && introducedTo !== undefined && introducedFrom > introducedTo) {
    throw new LegislationError("invalid_request", "introducedFrom must not be after introducedTo")
  }

  const sortValue = queryOptionalString(url, "sort") ?? "latest-action-desc"
  const sort = billSort(sortValue)

  if (sort === undefined) {
    throw new LegislationError("invalid_request", "sort is not supported for bill collections")
  }

  const input: BillBrowseInput = {
    classification: repeatedQueryValues(url, "classification"),
    cursor: queryOptionalString(url, "cursor"),
    introducedFrom,
    introducedTo,
    jurisdictionId: scope.jurisdictionId,
    limit,
    sessionId: scope.sessionId ?? queryOptionalString(url, "sessionId"),
    sort,
    status: repeatedQueryValues(url, "status"),
    subject: repeatedQueryValues(url, "subject")
  }

  if (!options.includeGlobalFilters) {
    return input
  }

  return {
    ...input,
    identifier: queryOptionalString(url, "identifier"),
    organizationId: queryOptionalString(url, "organizationId"),
    sponsorPersonId: queryOptionalString(url, "sponsorPersonId"),
    updatedFrom: queryOptionalDate(url, "updatedFrom")
  }
}

function billSort(value: string): BillBrowseInput["sort"] {
  switch (value) {
    case "identifier-asc":
    case "introduced-desc":
    case "latest-action-desc":
    case "updated-desc":
      return value
    default:
      return undefined
  }
}

type CoreRoute =
  | { name: "listBills" | "listSupportingMaterials" }
  | { documentId: string; name: "getDocumentSection"; sectionId: string }
  | { jurisdictionId: string; name: "listJurisdictionBills" }
  | { materialId: string; name: "getSupportingMaterial" }
  | { materialId: string; name: "getSupportingMaterialSection"; sectionId: string }
  | { name: "listSessionBills"; sessionId: string }

function routeMatch(method: string | undefined, pathname: string): CoreRoute | undefined {
  if (method !== "GET") {
    return undefined
  }

  if (pathname === "/api/bills") {
    return { name: "listBills" }
  }

  if (pathname === "/api/supporting-materials") {
    return { name: "listSupportingMaterials" }
  }

  const segments = pathname
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment)
      } catch {
        throw new LegislationError("invalid_request", "Path contains invalid percent encoding")
      }
    })

  if (segments[0] !== "api") {
    return undefined
  }

  if (segments[1] === "jurisdictions" && isString(segments[2])) {
    if (segments.length === 4 && segments[3] === "bills") {
      return { jurisdictionId: segments[2], name: "listJurisdictionBills" }
    }

    return undefined
  }

  if (segments[1] === "sessions" && isString(segments[2])) {
    return segments.length === 4 && segments[3] === "bills"
      ? { name: "listSessionBills", sessionId: segments[2] }
      : undefined
  }

  if (segments[1] === "documents" && isString(segments[2])) {
    return segments[3] === "sections" && segments.length === 5 && isString(segments[4])
      ? {
          documentId: canonicalPathId(segments[2], "documentId"),
          name: "getDocumentSection",
          sectionId: canonicalPathId(segments[4], "sectionId")
        }
      : undefined
  }

  if (segments[1] === "supporting-materials" && isString(segments[2])) {
    if (segments.length === 3) {
      return { materialId: segments[2], name: "getSupportingMaterial" }
    }

    return segments[3] === "sections" && segments.length === 5 && isString(segments[4])
      ? {
          materialId: canonicalPathId(segments[2], "materialId"),
          name: "getSupportingMaterialSection",
          sectionId: canonicalPathId(segments[4], "sectionId")
        }
      : undefined
  }

  return undefined
}

function canonicalPathId(value: string, name: string): string {
  if (value.length < 1 || value.length > 256) {
    throw new LegislationError("invalid_request", `${name} must be between 1 and 256 characters`)
  }

  return value
}

function allowedQueryParameters(name: CoreRoute["name"]): readonly string[] {
  switch (name) {
    case "listBills":
      return [
        "classification",
        "cursor",
        "identifier",
        "introducedFrom",
        "introducedTo",
        "jurisdictionId",
        "limit",
        "organizationId",
        "sessionId",
        "sort",
        "sponsorPersonId",
        "status",
        "subject",
        "updatedFrom"
      ]
    case "listJurisdictionBills":
      return [
        "classification",
        "cursor",
        "introducedFrom",
        "introducedTo",
        "limit",
        "sessionId",
        "sort",
        "status",
        "subject"
      ]
    case "listSessionBills":
      return ["classification", "cursor", "introducedFrom", "introducedTo", "limit", "sort", "status", "subject"]
    case "listSupportingMaterials":
      return [
        "amendmentId",
        "billId",
        "classification",
        "cursor",
        "documentFrom",
        "documentTo",
        "jurisdictionId",
        "limit",
        "meetingId",
        "organizationId",
        "processingStatus",
        "sort"
      ]
    case "getSupportingMaterial":
      return []
    case "getDocumentSection":
    case "getSupportingMaterialSection":
      return []
  }
}

function querySupportingMaterialDateRange(url: URL) {
  const documentFrom = queryOptionalIsoDate(url, "documentFrom")
  const documentTo = queryOptionalIsoDate(url, "documentTo")

  if (documentFrom !== undefined && documentTo !== undefined && documentFrom > documentTo) {
    throw new LegislationError("invalid_request", "documentFrom must not be after documentTo")
  }

  return { documentFrom, documentTo }
}

function querySupportingMaterialProcessingStatus(url: URL): SupportingMaterialSearchInput["processingStatus"] {
  const value = queryOptionalString(url, "processingStatus")

  if (value === undefined) {
    return undefined
  }

  switch (value) {
    case "failed":
    case "pending":
    case "processed":
    case "processing":
    case "unsupported":
      return value
    default:
      throw new LegislationError("invalid_request", "processingStatus must be a supported processing status")
  }
}

function supportingMaterialSort(value: string): NonNullable<SupportingMaterialSearchInput["sort"]> {
  switch (value) {
    case "document-desc":
    case "title-asc":
    case "updated-desc":
      return value
    default:
      throw new LegislationError("invalid_request", "sort is not supported for supporting-material collections")
  }
}
