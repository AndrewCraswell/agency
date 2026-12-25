import { z } from "zod"
import { portal, linked, answer, type Portal, type ProviderAction, type emailCommand } from "../domain/connections"
import { type Identity } from "../domain/identity"
import { readJson, postJson } from "./httpClient"
import { scopeHeaders } from "./scope"

export async function invitationApi(command: z.infer<typeof emailCommand>, session?: Identity, signal?: AbortSignal) {
  return readJson(await postJson("/api/connection-email", command, scopeHeaders(session), signal))
}

function connections(workspaceId: string) {
  return "/api/connections?workspaceId=" + encodeURIComponent(workspaceId)
}

export async function listConnections(workspaceId: string, session: Identity | undefined, signal: AbortSignal) {
  const response = await fetch(connections(workspaceId), { headers: scopeHeaders(session), signal })

  return linked.parse(await readJson(response))
}

export async function changeConnection(
  workspaceId: string,
  session: Identity | undefined,
  command: ProviderAction,
  signal?: AbortSignal
) {
  const response = await postJson(connections(workspaceId), command, scopeHeaders(session), signal)
  const data: unknown = await response.json()

  if (!response.ok) {
    return { error: z.object({ error: z.string() }).parse(data).error }
  }

  return { value: answer.parse(data) }
}

export type PortalState =
  | { status: "loading" | "expired" | "requested" | "unavailable" | "error" | "renewalError" }
  | { status: "ready"; data: Portal }

export async function fetchPortal(token: string, renew: boolean, signal: AbortSignal): Promise<PortalState> {
  if (!token) {
    return { status: "unavailable" }
  }

  const response = await fetch("/api/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal,
    body: JSON.stringify(renew ? { token, renew } : { token })
  })

  if (response.status === 410) {
    const body = z.object({ expired: z.literal(true), requested: z.boolean() }).safeParse(await response.json())

    if (body.success) {
      return { status: body.data.requested ? "requested" : "expired" }
    }

    return { status: "unavailable" }
  }

  if (!response.ok) {
    return { status: renew ? "renewalError" : "error" }
  }

  return { status: "ready", data: portal.parse(await response.json()) }
}
