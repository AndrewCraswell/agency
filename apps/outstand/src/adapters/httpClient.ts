import { z } from "zod"
import type { Account } from "../application/organizationSession"
import { scopeHeaders } from "./scope.ts"

export function organizationHeaders(account: Account) {
  return { ...scopeHeaders(account.session), "X-Outstand-Preview": account.preview ? "1" : "0" }
}

const failure = z.union([
  z.object({ error: z.string().trim().min(1).max(500) }).transform(({ error }) => error),
  z.object({ title: z.string().trim().min(1).max(500) }).transform(({ title }) => title)
])

export async function readJson(response: Response) {
  const body: unknown = await response.json().catch(() => undefined)

  if (!response.ok) {
    const message = failure.safeParse(body)
    throw new Error(message.success ? message.data : "Couldn’t complete the request. Try again.")
  }

  if (body === undefined) {
    throw new Error("Couldn’t read the response. Try again.")
  }

  return body
}

export function postJson<Payload extends object>(
  path: string,
  data: Payload,
  headers: HeadersInit = {},
  signal?: AbortSignal
) {
  const requestHeaders = new Headers(headers)
  requestHeaders.set("Content-Type", "application/json")

  return fetch(path, { method: "POST", headers: requestHeaders, body: JSON.stringify(data), signal })
}
