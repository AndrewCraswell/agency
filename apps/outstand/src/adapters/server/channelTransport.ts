import { z } from "zod"

export class ProviderError extends Error {
  readonly status: number
  constructor(message: string, status = 502) {
    super(message)
    this.status = status
  }
}

const pagination = z.object({ hasMore: z.boolean(), nextCursor: z.string().nullish() })

const partialFailure = z.object({
  error: z.object({ code: z.literal("some_options_failed"), failed: z.array(z.unknown()) })
})

function failure(status: number, partial: z.ZodSafeParseResult<z.infer<typeof partialFailure>>) {
  if (partial.success) {
    return new ProviderError(
      "Some accounts connected. Check the list and retry the remaining " + partial.data.error.failed.length + ".",
      409
    )
  }

  if (status === 429) {
    return new ProviderError("Zernio is busy. Wait a moment and try again.", 429)
  }

  if (status === 401 || status === 403) {
    return new ProviderError("Check the organization’s Zernio key and permissions.")
  }

  if (status === 404) {
    return new ProviderError("This connection is no longer available.", 404)
  }

  if (status === 409) {
    return new ProviderError("This account changed. Refresh it before trying again.", 409)
  }

  if (status >= 400 && status < 500) {
    return new ProviderError("Zernio declined the request. Check your account details and plan.", 400)
  }

  return new ProviderError("Zernio is unavailable. Try again later.")
}

type RequestValue = string | number | boolean | undefined | RequestValue[] | { [key: string]: RequestValue }

export function channelTransport(key: string, send: typeof fetch = fetch) {
  async function call<T>(
    path: string,
    schema: z.ZodType<T>,
    method = "GET",
    body?: Record<string, RequestValue>,
    idempotency?: string
  ): Promise<T> {
    const headers = new Headers({ Authorization: "Bearer " + key, Accept: "application/json" })

    if (body) {
      headers.set("Content-Type", "application/json")
    }

    if (idempotency) {
      headers.set("Idempotency-Key", idempotency)
    }

    const response = await send("https://api.zernio.com/v2/" + path, {
      method,
      headers,
      redirect: "error",
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000)
    })

    const payload = response.status === 204 ? null : await response.json().catch(() => null)

    if (!response.ok) {
      throw failure(response.status, partialFailure.safeParse(payload))
    }

    return schema.parse(payload)
  }

  async function list<T>(path: string, schema: z.ZodType<T>, filters: Record<string, string>) {
    const result: T[] = []
    const params = new URLSearchParams({ ...filters, limit: "50" })
    const cursors = new Set<string>()

    for (;;) {
      const page = await call(path + "?" + params.toString(), z.object({ data: z.array(schema), pagination }))
      result.push(...page.data)

      if (!page.pagination.hasMore) {
        return result
      }

      const cursor = page.pagination.nextCursor

      if (!cursor || cursors.has(cursor) || cursors.size >= 99) {
        throw new ProviderError("Zernio returned an incomplete list. Refresh to try again.")
      }

      cursors.add(cursor)
      params.set("cursor", cursor)
    }
  }

  return { call, list }
}
