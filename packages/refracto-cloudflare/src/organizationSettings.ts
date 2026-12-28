import type { OrganizationDetails, OrganizationDomain } from "@better-apps/refracto/review/model"
import { newDomainSchema, organizationChangeSchema } from "@better-apps/refracto/review/schemas"
import { ConflictException, type OrganizationDomain as WorkosDomain, type WorkOS } from "@workos-inc/node"
import { attempted } from "./attempted.ts"
import { findOwners, isVerified } from "./emailDomains.ts"
import type { OrganizationRecords } from "./organizationRecords.ts"
import type { OrganizationLook } from "./organizationTeams.ts"
import { refuse } from "./sameSite.ts"

const NO_DOMAIN = "This domain isn’t on the list anymore."

export interface OrganizationSettingsOptions {
  workos: Pick<WorkOS, "organizationDomains" | "organizations">
  records: Pick<OrganizationRecords, "findOrganization" | "updateOrganization">
}

/** The name of an organization, and who can join it. WorkOS gives out the record of a domain, and looks for it. */
export function organizationSettings({ workos, records }: OrganizationSettingsOptions) {
  const { organizations, organizationDomains } = workos

  const listDomains = async ({ organization }: OrganizationLook) =>
    (await organizations.getOrganization(organization.workosOrganizationId)).domains

  const findDomain = async (look: OrganizationLook, name: string) =>
    (await listDomains(look)).find(({ domain }) => domain === name)

  async function isShared({ organization }: OrganizationLook, domain: WorkosDomain): Promise<boolean> {
    const owners = isVerified(domain) ? await findOwners(workos, domain.domain) : []

    return owners.some(({ id }) => id !== organization.workosOrganizationId)
  }

  const describe = async (look: OrganizationLook, domain: WorkosDomain) =>
    describeDomain(domain, await isShared(look, domain))

  return {
    async show(this: void, look: OrganizationLook): Promise<Response> {
      const { organizationId: id, organizationName } = look.organization
      const canChange = look.role === "admin"
      const [domains, saved] = await Promise.all([listDomains(look), records.findOrganization(id)])

      // Only an admin can do something about the other ones.
      const visible = domains.filter((domain) => canChange || isVerified(domain))

      const details: OrganizationDetails = {
        id,
        name: saved?.name ?? organizationName,
        domains: await Promise.all(visible.map((domain) => describe(look, domain))),
        newPeopleRole: saved?.newPeopleRole ?? "viewer",
        canChange
      }

      return Response.json(details)
    },

    async change({ organization }: OrganizationLook, request: Request): Promise<Response> {
      const { data: asked } = organizationChangeSchema.safeParse(await request.json().catch(() => null))

      if (!asked?.name && !asked?.newPeopleRole) {
        return refuse(400, "Enter a name for the organization, or choose a role.")
      }

      if (asked.name) {
        await organizations.updateOrganization({ organization: organization.workosOrganizationId, name: asked.name })
      }

      await records.updateOrganization(organization.organizationId, asked)

      return Response.json({})
    },

    async addDomain(look: OrganizationLook, request: Request): Promise<Response> {
      const { data: asked } = newDomainSchema.safeParse(await request.json().catch(() => null))

      if (!asked) {
        return refuse(400, "This domain can’t belong to an organization.")
      }

      const added = await attempted(
        organizationDomains.createOrganizationDomain({
          domain: asked.name,
          organizationId: look.organization.workosOrganizationId
        })
      )

      if (added instanceof ConflictException) {
        return refuse(409, `You already have ${asked.name}.`)
      }

      if (added instanceof Error) {
        throw added
      }

      return Response.json(await describe(look, added))
    },

    /** WorkOS gives out a new record each time, so this changes nothing while it still looks for the last one. */
    async checkDomain(look: OrganizationLook, name: string): Promise<Response> {
      const domain = await findDomain(look, name)

      if (!domain) {
        return refuse(404, NO_DOMAIN)
      }

      return Response.json(
        await describe(
          look,
          stateOf(domain) === "notFound" ? await organizationDomains.verifyOrganizationDomain(domain.id) : domain
        )
      )
    },

    /** Everyone who has joined with it stays. */
    async removeDomain(look: OrganizationLook, name: string): Promise<Response> {
      const domain = await findDomain(look, name)

      if (!domain) {
        return refuse(404, NO_DOMAIN)
      }

      await organizationDomains.deleteOrganizationDomain(domain.id)

      return Response.json({})
    }
  }
}

function describeDomain(domain: WorkosDomain, isShared: boolean): OrganizationDomain {
  const state = stateOf(domain)

  return {
    name: domain.domain,
    state,
    checkedAt: state === "notFound" ? domain.updatedAt.toISOString() : null,
    record: state === "verified" ? null : recordOf(domain),
    isShared
  }
}

function stateOf(domain: WorkosDomain): OrganizationDomain["state"] {
  if (isVerified(domain)) {
    return "verified"
  }

  // Without a token, nobody has started to look for it.
  return domain.state === "pending" && domain.verificationToken ? "waiting" : "notFound"
}

/** A TXT record of the domain itself. The value is as in WorkOS's guide for its API. */
const recordOf = ({ domain, verificationPrefix = "verification_token", verificationToken }: WorkosDomain) =>
  verificationToken ? { name: domain, value: `${verificationPrefix}=${verificationToken}` } : null
