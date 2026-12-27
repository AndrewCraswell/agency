import type { RepositoryAccess } from "@better-apps/refracto/contracts/repositoryHost"

/** What someone may do in a project. Each role may do everything that the ones after it may. */
export const ROLES = ["admin", "reviewer", "viewer"] as const

export type Role = (typeof ROLES)[number]

/** What Refracto's own database says about one person and one project. */
export interface ProjectGrants {
  /** An admin removed them from the company, and nobody has invited them again. */
  isRemoved: boolean
  /** Nobody limited the project to some teams. */
  isOpenToEveryone: boolean
  /** The project is open to everyone in the company, or one of their teams has it. */
  isInAudience: boolean
  /** Someone invited them to this project alone. */
  guestRole: Exclude<Role, "admin"> | null
}

/**
 * Decides which role someone has in a project, or none. Everything about a project asks this one function: its pages, its
 * pictures, and its Storybooks.
 */
export function decideRole(
  companyRole: Role | null,
  { isRemoved, isInAudience, guestRole }: ProjectGrants
): Role | null {
  // Being removed outlasts the company role, because WorkOS lets people with the company's address join again.
  const memberRole = isRemoved ? null : companyRole
  const asMember = memberRole === "admin" || isInAudience ? memberRole : null

  return ROLES.find((role) => role === asMember || role === guestRole) ?? null
}

/**
 * Decides whether someone can set up a project. That takes a role in the company, so it leaves out guests, and people who only
 * come through the repository.
 */
export function decideSetupRole(companyRole: Role | null, grants: ProjectGrants): Role | null {
  return decideRole(companyRole, { ...grants, guestRole: null })
}

/**
 * Whoever works in the repository gets into its project without an invitation. This counts for people without another role, and
 * only while the project is open to everyone. Reading a public repository says nothing, because everyone can.
 */
export function decideRepositoryRole({ canRead, canPush, isPrivate }: RepositoryAccess): Role | null {
  if (canPush) {
    return "reviewer"
  }

  return canRead && isPrivate ? "viewer" : null
}
