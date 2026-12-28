import type { CompanyInvitation } from "@better-apps/refracto/review/model"
import type { WorkOS } from "@workos-inc/node"
import type { CompanyRecords, Invited } from "./companyRecords.ts"
import { answerPage, findInvitation } from "./invitationLink.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"
import { readRole } from "./workosMembers.ts"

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

  /** WorkOS gives the role that the email was sent with, and an admin can have chosen another one since. */
  async function givePlace({ workosOrganizationId: organizationId, role }: Invited, userId: string): Promise<void> {
    const { data } = await users.listOrganizationMemberships({ organizationId, userId, statuses: ["active"] })
    const [membership] = data

    if (!membership) {
      await users.createOrganizationMembership({ organizationId, userId, roleSlug: role })
    } else if (readRole(membership) !== role) {
      await users.updateOrganizationMembership(membership.id, { roleSlug: role })
    }
  }

  /** An admin can choose another role while this gives the old one. Nobody is in the company before it has the newest one. */
  async function join(invited: Invited, person: Reviewer): Promise<void> {
    await givePlace(invited, person.id)

    if (await records.acceptInvitation(invited, person)) {
      return
    }

    const newest = await records.findInvitation(invited.id)

    if (newest) {
      await join(newest, person)
    }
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
        return refuse(410, "This invitation has expired. An admin can send you a new one.")
      }

      const { invited } = found

      if (found.state === "forSomeoneElse") {
        return refuse(403, `This invitation isn’t for ${person.email}.`)
      }

      if (found.isPending) {
        await users.acceptInvitation(invited.id)
      }

      await join(invited, person)

      return Response.json({})
    },
    async findPage(token, person) {
      const invitation = await findInvitation(workos, token)

      const hasJoined =
        invitation?.acceptedUserId === person.id && (await records.findInvitation(invitation.id)) === null

      return hasJoined ? "/projects" : answerPage(token)
    }
  }
}
