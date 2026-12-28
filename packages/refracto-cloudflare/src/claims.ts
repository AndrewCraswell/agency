import { attempted } from "./attempted.ts"
import type { OrganizationRecords, Invited } from "./organizationRecords.ts"
import { refuse } from "./sameSite.ts"

export const INVITATION_BUSY = "Someone is using this invitation right now. Try again in a moment."
const ORGANIZATION_BUSY = "Someone else is changing the organization right now. Try again in a moment."

export type ClaimRecords = Pick<OrganizationRecords, "claim" | "endClaim" | "renewClaim">

/**
 * Stops the work when another request has taken over, which happens when this one took too long. It gives the work the whole
 * time again, so it belongs right before everything that changes something.
 */
export type Keep = () => Promise<void>

class LostClaimError extends Error {}

interface Claim {
  of: "organization" | "invitation"
  id: string
  refuseBusy: () => Promise<Response> | Response
  work: (keep: Keep) => Promise<Response>
}

/** WorkOS and the database can't change in one step, so this keeps every other request away in the meantime. */
async function holdClaim(records: ClaimRecords, { of, id, refuseBusy, work }: Claim): Promise<Response> {
  let until = await records.claim(of, id)

  if (!until) {
    return refuseBusy()
  }

  async function keep() {
    until = until && (await records.renewClaim(of, id, until))

    if (!until) {
      throw new LostClaimError("Another request has taken over.")
    }
  }

  try {
    return await work(keep)
  } catch (error) {
    if (error instanceof LostClaimError) {
      return refuseBusy()
    }

    throw error
  } finally {
    // It ends by itself, so this isn't worth an error.
    await attempted(until ? records.endClaim(of, id, until) : Promise.resolve())
  }
}

/**
 * Changes something that depends on the rest of an organization. Two admins could otherwise give up their role at the
 * same moment, each because the other one is still there, or make two teams with the same name.
 */
export function holdOrganization(
  records: ClaimRecords,
  organizationId: string,
  work: (keep: Keep) => Promise<Response>
) {
  return holdClaim(records, {
    of: "organization",
    id: organizationId,
    refuseBusy: () => refuse(409, ORGANIZATION_BUSY),
    work
  })
}

export interface HeldInvitation {
  id: string
  /** Says no when the invitation is gone. */
  refuseGone: () => Response
  work: (invited: Invited, keep: Keep) => Promise<Response>
}

/**
 * Works on an invitation. Someone could otherwise join with a role that an admin has just changed, or after an admin took the
 * invitation back.
 */
export function holdInvitation(
  records: ClaimRecords & Pick<OrganizationRecords, "findInvitation">,
  { id, refuseGone, work }: HeldInvitation
) {
  return holdClaim(records, {
    of: "invitation",
    id,
    refuseBusy: async () => ((await records.findInvitation(id)) ? refuse(409, INVITATION_BUSY) : refuseGone()),
    async work(keep) {
      const invited = await records.findInvitation(id)

      return invited ? work(invited, keep) : refuseGone()
    }
  })
}
