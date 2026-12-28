import type { OrganizationMembership, WorkOS } from "@workos-inc/node"
import type { Members } from "./members.ts"
import { ROLES, type Role } from "./role.ts"

/**
 * Reads who works at an organization from WorkOS. The roles there have the same names as here: admin, reviewer, and
 * viewer.
 */
export function workosMembers({ userManagement: users }: Pick<WorkOS, "userManagement">): Members {
  return {
    async findRole(userId, organizationId) {
      const { data } = await users.listOrganizationMemberships({
        userId,
        organizationId,
        statuses: ["active", "inactive"]
      })

      const membership = data.find(({ status }) => status === "active") ?? data[0]

      if (!membership) {
        return null
      }

      return membership.status === "inactive" ? "inactive" : readRole(membership)
    },
    async listRoles(userId) {
      const memberships = await users.listOrganizationMemberships({ userId, statuses: ["active"] })
      const all = await memberships.autoPagination()

      return new Map(
        all.flatMap((membership): [string, Role][] => {
          const role = readRole(membership)

          return role ? [[membership.organizationId, role]] : []
        })
      )
    }
  }
}

/** The role of everyone whom WorkOS puts into an organization by itself, because of their email address. */
const UNDECIDED = "member"

/**
 * Returns null for someone whom only WorkOS has put there. They haven't joined yet, because it doesn't know what new
 * people can do, or that they have to choose between several organizations.
 */
export function readRole({ role, roles = [] }: Pick<OrganizationMembership, "role" | "roles">): Role | null {
  const slugs = new Set([role, ...roles].map(({ slug }) => slug))
  const known = ROLES.find((name) => slugs.has(name))

  // A role that Refracto doesn't know only lets someone look.
  return known ?? (slugs.size === 1 && slugs.has(UNDECIDED) ? null : "viewer")
}
