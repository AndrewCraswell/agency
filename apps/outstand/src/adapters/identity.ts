import { z } from "zod"
import { type Identity, type Command } from "../domain/identity"
import { workspaceSchema } from "../domain/model"
import { postJson, readJson } from "./httpClient"
import { scopeHeaders } from "./scope"

export async function requestDirectory(session: Identity, command?: Command, signal?: AbortSignal) {
  const headers = scopeHeaders(session)

  const response = command
    ? await postJson("/api/organizations", command, headers, signal)
    : await fetch("/api/organizations", { headers, signal })

  return readJson(response)
}

export async function emailAvailable() {
  return z.object({ email: z.boolean() }).parse(await readJson(await fetch("/api/auth-status"))).email
}

export function openAgencyDemo(signal: AbortSignal) {
  return fetch("/api/sample?open=agency", { method: "POST", signal })
}

export async function switchSampleOrganization() {
  return (await fetch("/api/sample", { method: "POST" })).ok
}

const info = z.object({
  mark: workspaceSchema.shape.mark.nullish(),
  count: z.number(),
  workspaceName: z.string(),
  organizationName: z.string(),
  resume: z.boolean(),
  codeExpires: z.number(),
  expires: z.number()
})

export type GuestDetails = z.infer<typeof info>

export async function guestInvitation(token: string, signal: AbortSignal) {
  const response = await postJson("/api/guest/verify", { token }, {}, signal)

  if (response.status === 410) {
    return
  }

  return info.parse(await readJson(response))
}

export async function verifyGuest(token: string, code: string) {
  await readJson(await postJson("/api/guest/verify", { token, code }))
}
