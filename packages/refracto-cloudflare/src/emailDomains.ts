import { readDomain } from "@better-apps/refracto/review/organizationDomains"
import type { Organization, OrganizationDomain, WorkOS } from "@workos-inc/node"
import { attempted } from "./attempted.ts"

type Organizations = Pick<WorkOS, "organizations">

/** WorkOS also has some from before it asked for a record. */
const VERIFIED: ReadonlySet<string> = new Set(["verified", "legacy_verified"])

/** Whether the organization has proven that the domain is its own. */
export const isVerified = ({ state }: Pick<OrganizationDomain, "state">) => VERIFIED.has(state)

/** Finds everyone at WorkOS who has proven that this domain is their own. A large company can be there more than once. */
export async function findOwners({ organizations }: Organizations, domain: string): Promise<readonly Organization[]> {
  const found = await organizations.listOrganizations({ domains: [domain] })
  const all = await found.autoPagination()

  return all.filter(({ domains }) => domains.some((own) => own.domain === domain && isVerified(own)))
}

/** Returns null for an address that says nothing about where someone works. */
export const domainOf = (email: string) => readDomain(email).domain

/** Finds one that new people can join with. Returns null when there is none, and when WorkOS isn't answering. */
export async function findOwnDomain({ organizations }: Organizations, organizationId: string): Promise<string | null> {
  const organization = await attempted(organizations.getOrganization(organizationId))

  if (organization instanceof Error) {
    console.error("Nobody could read the domains of an organization.", organization)

    return null
  }

  return organization.domains.find(isVerified)?.domain ?? null
}
