import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { attempted } from "./attempted.ts"
import type { CompanyRecords, Project } from "./companyRecords.ts"
import type { Members } from "./members.ts"
import { createMemory } from "./memory.ts"
import { NO_PROJECT, NOT_ANSWERING, withoutKey, type Permission, type ProjectAccess } from "./projectAccess.ts"
import { decideRole, type Role } from "./role.ts"
import type { Reviewer } from "./signIn.ts"

/** Someone who loses their access can look for this long. They can't review any more from the first moment. */
const ROLE_LIFE_MS = 5 * 60_000

export interface AccessByRoleOptions {
  project: Pick<Project, "id" | "repository" | "workosOrganizationId">
  host: Pick<RepositoryHost, "name">
  members: Members
  records: Pick<CompanyRecords, "findGrants">
}

/** Decides by someone's role in the project. It comes from their company, one of their teams, or an invitation. */
export function accessByRole({ project, host, members, records }: AccessByRoleOptions): ProjectAccess {
  const known = createMemory<Role | null>({ lifeMs: ROLE_LIFE_MS })

  async function readRole(reviewer: Reviewer): Promise<Role | null> {
    const [grants, companyRole] = await Promise.all([
      records.findGrants(project.id, reviewer),
      members.findRole(reviewer.id, project.workosOrganizationId)
    ])

    return known.keep(reviewer.id, grants && decideRole(companyRole, grants))
  }

  async function decide(role: Promise<Role | null>, reviewer: Reviewer, refused: readonly Role[]): Promise<Permission> {
    const found = await attempted(role)

    if (found instanceof Error) {
      console.error("Nobody could tell which role someone has.", found)

      return { isGranted: false, status: 503, message: NOT_ANSWERING }
    }

    if (!found) {
      return { isGranted: false, status: 404, message: NO_PROJECT }
    }

    if (refused.includes(found)) {
      return { isGranted: false, status: 403, message: "You can look at this project, but not review its changes." }
    }

    return reviewer.token === null ? withoutKey(host.name, project.repository) : { isGranted: true }
  }

  return {
    canOpen(reviewer) {
      const recent = known.read(reviewer.id)

      return decide(recent === undefined ? readRole(reviewer) : Promise.resolve(recent), reviewer, [])
    },
    canReview: (reviewer) => decide(readRole(reviewer), reviewer, ["viewer"])
  }
}
