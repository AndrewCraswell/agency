import type { CompanyRecords, Project } from "./companyRecords.ts"
import type { Members } from "./members.ts"
import { decideSetupRole, type Role } from "./role.ts"

export interface SetupRoleOptions {
  records: Pick<CompanyRecords, "findGrants">
  members: Pick<Members, "findRole">
}

/** What someone may do about the project itself. It is null for people from outside, even when the project is open to them. */
export async function readSetupRole(
  { records, members }: SetupRoleOptions,
  project: Pick<Project, "id" | "workosOrganizationId">,
  person: { id: string; email: string }
): Promise<Role | null> {
  const [grants, companyRole] = await Promise.all([
    records.findGrants(project.id, person),
    members.findRole(person.id, project.workosOrganizationId)
  ])

  return grants && decideSetupRole(companyRole === "inactive" ? null : companyRole, grants)
}
