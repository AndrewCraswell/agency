import type { CompanyInvitation } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"

const INVITATIONS: ReadonlyMap<string | null, CompanyInvitation> = new Map([
  [
    "contoso",
    { state: "open", id: "contoso", company: "Contoso", project: null, invitedBy: "Mona Kane", role: "reviewer" }
  ],
  ["fabrikam", { state: "forSomeoneElse", company: "Fabrikam", project: null }]
] as const)

/** Lets someone set up a company or join one. The demo has the same company before and after that. */
export const demoCompanies: Pick<
  ReviewSource,
  "acceptInvitation" | "createCompany" | "joinCompany" | "loadNewCompanyOptions"
> = {
  loadNewCompanyOptions: async (invitationId) => ({
    invitation: invitationId === null ? null : (INVITATIONS.get(invitationId) ?? { state: "expired" }),
    companies: []
  }),
  createCompany: async () => ({ companyId: "contoso" }),
  joinCompany: async () => undefined,
  acceptInvitation: async () => undefined
}
