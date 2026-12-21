import { searchPageSchema } from "@repo/legislation-core/api-client/envelopes"
import {
  legalSearchRequestSchema,
  validateLegalSearchResponse
} from "@repo/legislation-core/api-client/legal-search-contract"
import { LegislationError } from "@repo/legislation-core/domain/errors"
import {
  apiSearchPage,
  assertAllowedQueryParameters,
  readJsonBody,
  requestUrl,
  sendApiError,
  sendApiJson,
  type HttpApiHandler
} from "./http"
import type { createLegalSearch } from "./legal-search-read"

export function createLegalSearchApiHandler(
  search: ReturnType<typeof createLegalSearch>,
  origin: string
): HttpApiHandler {
  return async (request, response) => {
    const url = requestUrl(request)

    if (request.method !== "POST" || url.pathname !== "/api/search/legal") {
      return false
    }

    response.setHeader("cache-control", "private, no-store")

    try {
      assertAllowedQueryParameters(url, [])
      const parsed = legalSearchRequestSchema.safeParse(await readJsonBody(request, 32768))

      if (!parsed.success) {
        throw new LegislationError("invalid_request", "Invalid legal search request")
      }

      const page = await search(parsed.data, origin)

      const envelope = searchPageSchema.parse(
        apiSearchPage(request, page, parsed.data.limit, { mode: parsed.data.mode, isReranked: false, models: [] })
      )

      // POST continuation reuses this endpoint and places nextCursor in the JSON body.
      const links = { self: url.pathname, next: page.nextCursor === undefined ? null : url.pathname }
      sendApiJson(
        response,
        200,
        validateLegalSearchResponse({ ...envelope, links, meta: { ...envelope.meta, legal: page.legal } }, parsed.data)
      )
    } catch (error) {
      sendApiError(request, response, error)
    }

    return true
  }
}
