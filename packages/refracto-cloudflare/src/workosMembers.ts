import type { WorkOS } from "@workos-inc/node"
import type { Members } from "./members.ts"
import { ROLES } from "./role.ts"

/** Reads who works at a company from WorkOS. The roles there have the same names as here: admin, reviewer, and viewer. */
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

      if (membership.status === "inactive") {
        return "inactive"
      }

      const slugs = new Set([membership.role, ...(membership.roles ?? [])].map(({ slug }) => slug))

      // A role that Refracto doesn't know, such as WorkOS's own "member", only lets someone look.
      return ROLES.find((role) => slugs.has(role)) ?? "viewer"
    }
  }
}
