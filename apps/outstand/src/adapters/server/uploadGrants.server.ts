import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { mediaAccess } from "../../db/schema.ts"
import type { Organization } from "../../domain/model"

export async function validUploads(db: D1Database, organizationId: string, document: Organization) {
  const sources = document.workspaces.flatMap(({ id, cloudLibrary }) =>
    (cloudLibrary?.files ?? []).map(({ src }) => ({ src, workspaceId: id }))
  )

  const uploads = [...document.media, ...sources].filter((m) => m.src.startsWith("/api/media/"))

  if (!uploads.length) {
    return true
  }

  const rows = await drizzle(db)
    .select({ id: mediaAccess.id, workspaceId: mediaAccess.workspaceId })
    .from(mediaAccess)
    .where(eq(mediaAccess.organizationId, organizationId))

  const grants = new Map(rows.map((r) => ["/api/media/" + r.id, r.workspaceId]))

  return uploads.every((m) => grants.get(m.src) === m.workspaceId)
}
