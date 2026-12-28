import type { OrganizationInvitation } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"

const INVITATIONS: ReadonlyMap<string | null, OrganizationInvitation> = new Map([
  [
    "contoso",
    { state: "open", id: "contoso", organization: "Contoso", project: null, invitedBy: "Mona Kane", role: "reviewer" }
  ],
  ["fabrikam", { state: "forSomeoneElse", organization: "Fabrikam", project: null }]
] as const)

/** Lets someone set up an organization or join one. The demo has the same organization before and after that. */
export const demoOrganizations: Pick<
  ReviewSource,
  "acceptInvitation" | "createOrganization" | "joinOrganization" | "loadNewOrganizationOptions"
> = {
  loadNewOrganizationOptions: async (invitationId) => ({
    invitation: invitationId === null ? null : (INVITATIONS.get(invitationId) ?? { state: "expired" }),
    organizations: []
  }),
  createOrganization: async () => ({ organizationId: "contoso" }),
  joinOrganization: async () => undefined,
  acceptInvitation: async () => undefined
}
