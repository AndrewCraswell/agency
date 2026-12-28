import type { OrganizationDetails, OrganizationDomain } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"

export interface DemoOrganization {
  readName: () => string
  actions: Pick<ReviewSource, "addDomain" | "checkDomain" | "loadOrganization" | "removeDomain" | "updateOrganization">
}

/** The demo's organization. One of its domains still waits for a record. */
export function createDemoOrganization(): DemoOrganization {
  let organization: OrganizationDetails = {
    id: "contoso",
    name: "Contoso",
    domains: [
      { name: "contoso.com", state: "verified", checkedAt: null, record: null, isShared: false },
      waitFor("contoso-air.com")
    ],
    newPeopleRole: "reviewer",
    canChange: true
  }

  const changeDomains = (change: (domains: readonly OrganizationDomain[]) => readonly OrganizationDomain[]) => {
    organization = { ...organization, domains: change(organization.domains) }
  }

  return {
    readName: () => organization.name,
    actions: {
      loadOrganization: async () => organization,
      async updateOrganization(change) {
        organization = { ...organization, ...change }
      },
      async addDomain(name) {
        const domain = waitFor(name)
        changeDomains((domains) => [...domains, domain])

        return domain
      },
      async checkDomain(name) {
        const found: OrganizationDomain = { ...waitFor(name), state: "verified", record: null }
        changeDomains((domains) => domains.map((domain) => (domain.name === name ? found : domain)))

        return found
      },
      async removeDomain(name) {
        changeDomains((domains) => domains.filter((domain) => domain.name !== name))
      }
    }
  }
}

function waitFor(name: string): OrganizationDomain {
  return {
    name,
    state: "waiting",
    checkedAt: null,
    record: { name: "refracto-domain-verification-z3kjny", value: "m5Oztg3jdK4NJLgs8uIlIprMw" },
    isShared: false
  }
}
