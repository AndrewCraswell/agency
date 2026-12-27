import type { Role } from "./role.ts"

/** Knows who works at a company. */
export interface Members {
  /**
   * Returns null for someone who doesn't work there, and "inactive" for someone whom the company switched off. Rejects when
   * nobody can tell right now.
   */
  findRole(this: void, userId: string, workosOrganizationId: string): Promise<Role | "inactive" | null>
  /** Finds all companies where someone works, by their ID at WorkOS. Leaves out the ones that switched them off. */
  listRoles(this: void, userId: string): Promise<ReadonlyMap<string, Role>>
}
