import type { CompanyDetails, CompanyDomain } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"

export interface DemoCompany {
  readName: () => string
  actions: Pick<ReviewSource, "addDomain" | "checkDomain" | "loadCompany" | "removeDomain" | "updateCompany">
}

/** The demo's company. One of its domains still waits for a record. */
export function createDemoCompany(): DemoCompany {
  let company: CompanyDetails = {
    id: "contoso",
    name: "Contoso",
    domains: [
      { name: "contoso.com", state: "verified", checkedAt: null, record: null, isShared: false },
      waitFor("contoso-air.com")
    ],
    newPeopleRole: "reviewer",
    canChange: true
  }

  const changeDomains = (change: (domains: readonly CompanyDomain[]) => readonly CompanyDomain[]) => {
    company = { ...company, domains: change(company.domains) }
  }

  return {
    readName: () => company.name,
    actions: {
      loadCompany: async () => company,
      async updateCompany(change) {
        company = { ...company, ...change }
      },
      async addDomain(name) {
        const domain = waitFor(name)
        changeDomains((domains) => [...domains, domain])

        return domain
      },
      async checkDomain(name) {
        changeDomains((domains) =>
          domains.map((domain) => (domain.name === name ? { ...domain, state: "verified", record: null } : domain))
        )
      },
      async removeDomain(name) {
        changeDomains((domains) => domains.filter((domain) => domain.name !== name))
      }
    }
  }
}

function waitFor(name: string): CompanyDomain {
  return {
    name,
    state: "waiting",
    checkedAt: null,
    record: { name: "refracto-domain-verification-z3kjny", value: "m5Oztg3jdK4NJLgs8uIlIprMw" },
    isShared: false
  }
}
