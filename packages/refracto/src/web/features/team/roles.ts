import type { OrganizationRole } from "../../../review/model.ts"

export const roleNames: Record<OrganizationRole, string> = { admin: "Admin", reviewer: "Reviewer", viewer: "Viewer" }

export const memberRoles: readonly OrganizationRole[] = ["admin", "reviewer", "viewer"]

/** A guest never changes anything about the organization. */
export const guestRoles: readonly OrganizationRole[] = ["reviewer", "viewer"]
