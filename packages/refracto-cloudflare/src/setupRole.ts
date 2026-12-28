import type { Members } from "./members.ts"
import type { OrganizationRecords, Project } from "./organizationRecords.ts"
import { decideSetupRole, type Role } from "./role.ts"

export interface SetupRoleOptions {
  records: Pick<OrganizationRecords, "findGrants">
  members: Pick<Members, "findRole">
}

/** What someone may do about the project itself. It is null for people from outside, even when the project is open to them. */
export async function readSetupRole(
  { records, members }: SetupRoleOptions,
  project: Pick<Project, "id" | "workosOrganizationId">,
  person: { id: string; email: string }
): Promise<Role | null> {
  const [grants, organizationRole] = await Promise.all([
    records.findGrants(project.id, person),
    members.findRole(person.id, project.workosOrganizationId)
  ])

  return grants && decideSetupRole(organizationRole === "inactive" ? null : organizationRole, grants)
}
