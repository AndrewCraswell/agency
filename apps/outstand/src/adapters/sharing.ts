import { z } from "zod"
import type { Account } from "../application/organizationSession"
import { clientCopySchema, linkState } from "../domain/clientCopy"
import { postJson, readJson, organizationHeaders } from "./httpClient"

const invitation = z.object({
  id: z.string(),
  email: z.string(),
  expires: z.number(),
  verified: z.boolean(),
  codeExpired: z.boolean(),
  deliveryFailed: z.boolean(),
  count: z.number(),
  url: z.string()
})

const created = z.object({ url: z.string() })

export type Invitation = z.infer<typeof invitation>

export type CreatedLink = z.infer<typeof created>

type LinkUpdate = {
  action: "invite" | "renew" | "revoke"
  workspaceId: string
  id?: string
  posts: string[]
  simulateFailure?: boolean
  email: string
  revision: number
}

type ReportLink = { action: "status" | "create" | "revoke"; report: string; revision: number; recipient: string | null }

export async function listReviewLinks(workspaceId: string, scope: string, preview: boolean, signal: AbortSignal) {
  const response = await postJson(
    "/api/guest-links",
    { action: "list", workspaceId },
    { "X-Outstand-Scope": scope, "X-Outstand-Preview": preview ? "1" : "0" },
    signal
  )

  return z.object({ links: z.array(invitation) }).parse(await readJson(response)).links
}

export async function updateReviewLink(account: Account, command: LinkUpdate) {
  const response = await postJson("/api/guest-links", command, organizationHeaders(account))
  const body: unknown = await response.json()

  if (!response.ok) {
    return { error: z.object({ error: z.string() }).parse(body).error }
  }

  if (z.object({ deliveryFailed: z.literal(true) }).safeParse(body).success) {
    return { deliveryFailed: true }
  }

  return { value: command.action === "revoke" ? undefined : created.parse(body) }
}

export async function reportAccess(account: Account, command: ReportLink, signal?: AbortSignal) {
  const response = await postJson("/api/report-links", command, organizationHeaders(account), signal)

  if (response.status === 422) {
    throw new Error("Choose a reviewer who has accepted an invitation for this client.")
  }

  if (!response.ok) {
    throw new Error(
      response.status === 409 ? "This report changed. Reload before sharing." : "Couldn’t load link access. Try again."
    )
  }

  return linkState.parse(await response.json())
}

export async function sharedReport(token: string, signal: AbortSignal) {
  const response = await postJson("/api/shared-report", { token }, {}, signal)

  if (response.status === 401 || response.status === 403) {
    return
  }

  return clientCopySchema.parse(await readJson(response))
}
