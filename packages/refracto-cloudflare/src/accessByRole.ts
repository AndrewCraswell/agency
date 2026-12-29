import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { attempted } from "./attempted.ts"
import type { Members } from "./members.ts"
import { createMemory } from "./memory.ts"
import type { OrganizationRecords, Project } from "./organizationRecords.ts"
import {
  canCommit,
  NO_PROJECT,
  NOT_ANSWERING,
  notAnswering,
  readRepositoryAccess,
  type Permission,
  type ProjectAccess
} from "./projectAccess.ts"
import { decideOrganizationRole, decideRepositoryRole, decideRole, type Role } from "./role.ts"
import type { Reviewer } from "./signIn.ts"

/** Someone who loses their access can look for this long. They can't review any more from the first moment. */
const ROLE_LIFE_MS = 5 * 60_000

interface Place {
  role: Role
  /** Whether they are in the organization. Guests aren't, and neither are people who come through the repository. */
  isInOrganization: boolean
}

export interface AccessByRoleOptions {
  project: Pick<Project, "id" | "repository" | "repositoryId" | "workosOrganizationId">
  host: Pick<RepositoryHost, "address" | "name" | "readAccess">
  members: Members
  records: Pick<OrganizationRecords, "findGrants">
}

/**
 * Decides by someone's role in the project. It comes from their organization, one of their teams, an invitation, or
 * their own access to the repository.
 */
export function accessByRole({ project, host, members, records }: AccessByRoleOptions): ProjectAccess {
  const known = createMemory<Place>({ lifeMs: ROLE_LIFE_MS })
  const repository = { path: project.repository, id: project.repositoryId }

  /** Connecting an account can open a project, so what was true without it doesn't count any more. */
  const keyOf = ({ id, accounts }: Reviewer) => JSON.stringify([id, accounts.get(host.address)?.name])

  async function readRole(reviewer: Reviewer): Promise<Role | "silent" | null> {
    const [grants, organizationRole] = await Promise.all([
      records.findGrants(project.id, reviewer),
      members.findRole(reviewer.id, project.workosOrganizationId)
    ])

    const isInactive = organizationRole === "inactive"
    const role = grants && decideRole(isInactive ? null : organizationRole, grants)
    const canComeThroughRepository = !role && grants?.isOpenToEveryone && !grants.isRemoved && !isInactive
    const found = canComeThroughRepository ? await readRepositoryRole(reviewer) : role

    if (found && found !== "silent") {
      const isInOrganization =
        !isInactive && grants !== null && decideOrganizationRole(organizationRole, grants) !== null

      return known.keep(keyOf(reviewer), { role: found, isInOrganization }).role
    }

    // Nobody waits to get in after they were invited, or connected their account again. So a no is never remembered.
    if (!found) {
      known.forget(keyOf(reviewer))
    }

    return found
  }

  async function readRepositoryRole(reviewer: Reviewer): Promise<Role | "silent" | null> {
    const access = await readRepositoryAccess(reviewer, host, repository)

    if (access === "silent") {
      return access
    }

    return access instanceof Object ? decideRepositoryRole(access) : null
  }

  async function decide(
    role: Promise<Role | "silent" | null>,
    next: (role: Role) => Permission | Promise<Permission>
  ): Promise<Permission> {
    const found = await attempted(role)

    if (found instanceof Error) {
      console.error("Nobody could tell which role someone has.", found)

      return { isGranted: false, status: 503, message: NOT_ANSWERING }
    }

    if (found === "silent") {
      return { isGranted: false, status: 503, message: notAnswering(host.name) }
    }

    return found ? next(found) : { isGranted: false, status: 404, message: NO_PROJECT }
  }

  return {
    canOpen(reviewer) {
      const recent = known.read(keyOf(reviewer))

      return decide(recent ? Promise.resolve(recent.role) : readRole(reviewer), () => ({ isGranted: true }))
    },
    canReview: (reviewer) =>
      decide(readRole(reviewer), (role) =>
        role === "viewer"
          ? {
              isGranted: false,
              status: 403,
              message: "You can look at this project, but not review its changes.",
              reason: "viewer"
            }
          : canCommit(reviewer, host, repository)
      ),
    canComment: (reviewer) => decide(readRole(reviewer), () => ({ isGranted: true })),
    canResolve: (reviewer) =>
      decide(readRole(reviewer), (role) =>
        role === "viewer"
          ? {
              isGranted: false,
              status: 403,
              message:
                "You can comment on this project, but only a reviewer can resolve a comment or block an approval.",
              reason: "viewer"
            }
          : { isGranted: true }
      ),
    async canSeeAddresses(reviewer) {
      const key = keyOf(reviewer)

      if (!known.read(key)) {
        await attempted(readRole(reviewer))
      }

      return known.read(key)?.isInOrganization ?? false
    }
  }
}
