import { attempted } from "./attempted.ts"
import type { CompanyRecords, Invited } from "./companyRecords.ts"
import { refuse } from "./sameSite.ts"

export const INVITATION_BUSY = "Someone is using this invitation right now. Try again in a moment."

export interface HeldInvitation {
  id: string
  /** Says no when the invitation is gone. */
  refuseGone: () => Response
  work: (invited: Invited) => Promise<Response>
}

/**
 * Works on an invitation while no other request can. WorkOS and the database can't change in one step, so without this someone
 * could join with a role that an admin has just changed, or after an admin took the invitation back.
 */
export async function holdInvitation(
  records: Pick<CompanyRecords, "claimInvitation" | "releaseInvitation">,
  { id, refuseGone, work }: HeldInvitation
): Promise<Response> {
  const invited = await records.claimInvitation(id)

  if (invited === "busy") {
    return refuse(409, INVITATION_BUSY)
  }

  if (!invited) {
    return refuseGone()
  }

  try {
    return await work(invited)
  } finally {
    // It ends by itself, so this isn't worth an error.
    await attempted(records.releaseInvitation(id))
  }
}
