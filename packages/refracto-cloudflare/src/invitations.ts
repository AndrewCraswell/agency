import type { CompanyInvitation } from "@better-apps/refracto/review/model"
import type { WorkOS } from "@workos-inc/node"
import type { CompanyRecords, Invited } from "./companyRecords.ts"
import { givePlace } from "./givePlace.ts"
import { answerPage, findInvitation } from "./invitationLink.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const EXPIRED = "This invitation has expired. An admin can send you a new one."

export interface InvitationsOptions {
  workos: Pick<WorkOS, "userManagement">
  records: Pick<CompanyRecords, "acceptInvitation" | "findInvitation">
}

/** What someone can do with the link from their email. The token is the secret in it. */
export interface Invitations {
  describe(token: string, person: Reviewer): Promise<CompanyInvitation>
  accept(token: string, person: Reviewer): Promise<Response>
  /** Where the link leads. People keep the email, so it opens their projects once they have joined. */
  findPage(token: string, person: Reviewer): Promise<string>
}

type Found =
  | { state: "open"; invited: Invited; isPending: boolean }
  | { state: "forSomeoneElse"; invited: Invited }
  | { state: "expired" }

export function invitations({ workos, records }: InvitationsOptions): Invitations {
  const { userManagement: users } = workos

  async function find(token: string, person: Reviewer): Promise<Found> {
    const invitation = await findInvitation(workos, token)
    const invited = invitation && (await records.findInvitation(invitation.id))

    // Signing in can accept it at WorkOS, which then forgets its last day. It is open here until the person has joined.
    const isOver = !invited || invited.expiresAt.getTime() <= Date.now()

    if (isOver || invitation.state === "expired" || invitation.state === "revoked") {
      return { state: "expired" }
    }

    return invited.email === person.email.toLowerCase()
      ? { state: "open", invited, isPending: invitation.state === "pending" }
      : { state: "forSomeoneElse", invited }
  }

  /**
   * WorkOS gives the role that the email was sent with. An admin can have chosen another one since, choose it while this gives
   * the old one, or take the invitation back. Nobody is in the company before they have the newest role, and a guest gets no
   * place in it. Returns false when the invitation is gone, without leaving the place that this made.
   */
  async function join(invited: Invited, person: Reviewer, madeBefore: string | null = null): Promise<boolean> {
    const { workosOrganizationId: organizationId, role, projectId } = invited
    const isMember = projectId === null
    const made = (isMember ? await givePlace(workos, { organizationId, userId: person.id, role }) : null) ?? madeBefore

    if (await records.acceptInvitation(invited, person)) {
      return true
    }

    const newest = await records.findInvitation(invited.id)

    if (newest) {
      return join(newest, person, made)
    }

    if (made) {
      await users.deleteOrganizationMembership(made)
    }

    return false
  }

  return {
    async describe(token, person) {
      const found = await find(token, person)

      if (found.state === "expired") {
        return found
      }

      const { organizationName: company, invitedBy, role } = found.invited

      return found.state === "open"
        ? { state: "open", id: token, company, invitedBy, role }
        : { state: "forSomeoneElse", company }
    },
    async accept(token, person) {
      const found = await find(token, person)

      if (found.state === "expired") {
        return refuse(410, EXPIRED)
      }

      const { invited } = found

      if (found.state === "forSomeoneElse") {
        return refuse(403, `This invitation isn’t for ${person.email}.`)
      }

      if (found.isPending) {
        await users.acceptInvitation(invited.id)
      }

      return (await join(invited, person)) ? Response.json({}) : refuse(410, EXPIRED)
    },
    async findPage(token, person) {
      const invitation = await findInvitation(workos, token)

      const hasJoined =
        invitation?.acceptedUserId === person.id && (await records.findInvitation(invitation.id)) === null

      return hasJoined ? "/projects" : answerPage(token)
    }
  }
}
