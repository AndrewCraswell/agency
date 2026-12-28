import type { CompanyRole } from "../../../review/model.ts"

export const roleNames: Record<CompanyRole, string> = { admin: "Admin", reviewer: "Reviewer", viewer: "Viewer" }

export const memberRoles: readonly CompanyRole[] = ["admin", "reviewer", "viewer"]

/** A guest never changes anything about the company. */
export const guestRoles: readonly CompanyRole[] = ["reviewer", "viewer"]
