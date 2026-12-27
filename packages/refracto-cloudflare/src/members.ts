import type { Role } from "./role.ts"

/** Knows who works at a company. */
export interface Members {
  /** Returns null for someone who doesn't work there. Rejects when nobody can tell right now. */
  findRole(this: void, userId: string, workosOrganizationId: string): Promise<Role | null>
}
