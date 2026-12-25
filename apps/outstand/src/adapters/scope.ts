import type { Identity } from "../domain/identity.ts"

export function scopeKey(session: Identity) {
  return encodeURIComponent(
    JSON.stringify([session.user, session.organizationId, session.role, session.workspaceId, session.access])
  )
}

export function scopeHeaders(session?: Identity): Record<string, string> {
  return session ? { "X-Outstand-Scope": scopeKey(session) } : {}
}
