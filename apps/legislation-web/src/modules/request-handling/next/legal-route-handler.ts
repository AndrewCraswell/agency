import { getNextLegislationApplication } from "../../legislation/runtime/runtime"
import { createLegalAgenciesApiHandler } from "../api/legal-agencies-routes"
import { createLegalBrowseApiHandler } from "../api/legal-browse-routes"
import { createLegalCitationApiHandler } from "../api/legal-citation-routes"
import { createLegalCodesApiHandler } from "../api/legal-codes-routes"
import { createLegalCoverageApiHandler } from "../api/legal-coverage-routes"
import { createLegalPassageApiHandler } from "../api/legal-passage-routes"
import { createLegalPublicationsApiHandler } from "../api/legal-publications-routes"
import { createLegalSearchApiHandler } from "../api/legal-search-routes"
import { createLegalTextApiHandler } from "../api/legal-text-routes"
import { createLegalVersionApiHandler } from "../api/legal-version-routes"
import { executeAuthenticatedApiRequest } from "./authenticated-api-request"

export async function handleLegalTextRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalTextApiHandler(application.readLegalText))
}

export async function handleLegalVersionRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalVersionApiHandler(application.readLegalVersion))
}

export async function handleLegalPassageRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalPassageApiHandler(application.legalPassages))
}

export async function handleLegalAgenciesRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalAgenciesApiHandler(application.legalAgencies))
}

export async function handleLegalCodesRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalCodesApiHandler(application.legalCodes))
}

export async function handleLegalCoverageRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalCoverageApiHandler(application.legalCoverage))
}

export async function handleLegalPublicationsRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalPublicationsApiHandler(application.legalPublications))
}

export async function handleLegalBrowseRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalBrowseApiHandler(application.legalBrowser))
}

export async function handleLegalCitationRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(request, createLegalCitationApiHandler(application.resolveLegalCitation))
}

export async function handleLegalSearchRequest(request: Request): Promise<Response> {
  const application = getNextLegislationApplication()

  return executeAuthenticatedApiRequest(
    request,
    createLegalSearchApiHandler(application.searchLegal, new URL(request.url).origin)
  )
}
