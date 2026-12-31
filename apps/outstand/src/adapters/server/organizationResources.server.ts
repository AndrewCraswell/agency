import { and, eq, sql, ne } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import type { OrganizationResources } from "../../application/ports"
import { providerAccounts, posts, organizationMembers, workspaceGrants, user } from "../../db/schema.ts"
import { organizationSchema } from "../../domain/model.ts"
import { validUploads } from "./uploadGrants.server.ts"

export function organizationResources(db: D1Database, organizationId: string, scope?: string): OrganizationResources {
  return {
    async roleEmails(workspaceId, role) {
      const member = organizationMembers
      const grant = workspaceGrants

      const rows = await drizzle(db)
        .select({ email: user.email, role: member.role, access: grant.role })
        .from(member)
        .innerJoin(user, eq(member.userId, user.id))
        .leftJoin(
          grant,
          and(
            eq(member.organizationId, grant.organizationId),
            eq(member.userId, grant.userId),
            eq(grant.workspaceId, workspaceId)
          )
        )
        .where(eq(member.organizationId, organizationId))

      return rows
        .filter((row) =>
          role === "Admins"
            ? row.role !== "Member" || row.access === "Admin"
            : row.role === "Member" && row.access === "Editor"
        )
        .map((row) => row.email.toLowerCase())
    },
    async canUseMedia(document) {
      if (scope && document.posts.length) {
        const conflict = await drizzle(db)
          .select({ id: posts.id })
          .from(posts)
          .where(
            and(
              eq(posts.organizationId, organizationId),
              ne(posts.workspaceId, scope),
              sql`${posts.id} in (select value from json_each(${JSON.stringify(document.posts.map((p) => p.id))}))`
            )
          )
          .get()

        if (conflict) {
          return false
        }
      }

      return validUploads(db, organizationId, document)
    },
    async accounts(workspaceId) {
      const rows = await drizzle(db)
        .select({ data: providerAccounts.data })
        .from(providerAccounts)
        .where(
          and(
            eq(providerAccounts.organizationId, organizationId),
            workspaceId ? eq(providerAccounts.workspaceId, workspaceId) : undefined
          )
        )

      return organizationSchema.shape.accounts.parse(rows.map((row) => JSON.parse(row.data)))
    }
  }
}
