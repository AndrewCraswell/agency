import type { WorkOS } from "@workos-inc/node"
import { createId, type CompanyRecords } from "./companyRecords.ts"

export interface CreateCompanyOptions {
  workos: Pick<WorkOS, "organizations" | "userManagement">
  records: Pick<CompanyRecords, "addOrganization">
  name: string
  /** The WorkOS ID of the person who sets it up. They become its first admin. */
  founderId: string
}

/** Creates a company, and returns its ID. */
export async function createCompany({ workos, records, name, founderId }: CreateCompanyOptions): Promise<string> {
  const id = createId()
  const organization = await workos.organizations.createOrganization({ name, externalId: id })

  try {
    await workos.userManagement.createOrganizationMembership({
      organizationId: organization.id,
      userId: founderId,
      roleSlug: "admin"
    })

    await records.addOrganization({ id, workosId: organization.id, name })
  } catch (error) {
    // Half a company would be in WorkOS for good, and nobody could open it.
    await workos.organizations.deleteOrganization(organization.id)
    throw error
  }

  return id
}
