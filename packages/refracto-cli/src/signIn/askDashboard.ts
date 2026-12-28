import { CommandError } from "@better-apps/refracto/commandError"
import type { z } from "zod"

const TIMEOUT_MS = 15_000

export interface DashboardQuestion {
  method?: "DELETE" | "GET" | "POST"
  token?: string
  body?: Readonly<Record<string, string | null>>
  timeoutMs?: number
}

/** Sends a question to the dashboard. Fails when nobody answers, or when the dashboard itself has a problem. */
export async function askDashboard(
  address: string,
  path: string,
  { method = "GET", token, body, timeoutMs = TIMEOUT_MS }: DashboardQuestion = {}
): Promise<Response> {
  const headers = new Headers()

  if (body) {
    headers.set("content-type", "application/json")
  }

  if (token) {
    headers.set("authorization", `Bearer ${token}`)
  }

  const response = await fetch(new URL(path, address), {
    method,
    headers,
    body: body && JSON.stringify(body),
    // No other address may get the token or the secret.
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs)
  }).catch(() => null)

  if (!response || response.status >= 500) {
    throw new CommandError(`${nameDashboard(address)} isn't answering. Runs on this computer still work.`, {
      code: "dashboardNotAnswering",
      next: "refracto status",
      nextReason: "See the newest one"
    })
  }

  return response
}

/** Reads an answer that has to have this form. Another website could be at the address that someone typed. */
export async function readAnswer<Answer>(
  response: Response,
  schema: z.ZodType<Answer>,
  address: string
): Promise<Answer> {
  const { data } = schema.safeParse(await response.json().catch(() => null))

  if (data === undefined) {
    throw new CommandError(`${nameDashboard(address)} didn't answer the way Refracto does. Check the address.`, {
      code: "dashboardNotAnswering"
    })
  }

  return data
}

/** Such as `app.refracto.dev`. */
export const nameDashboard = (address: string) => new URL(address).host
