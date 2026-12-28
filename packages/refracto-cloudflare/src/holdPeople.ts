import { attempted } from "./attempted.ts"
import type { CompanyRecords } from "./companyRecords.ts"
import { refuse } from "./sameSite.ts"

/**
 * Changes the people of a company while no other request can. Two admins could otherwise give up their role at the same moment,
 * each because the other one is still there.
 */
export async function holdPeople(
  records: Pick<CompanyRecords, "claimPeople" | "releasePeople">,
  organizationId: string,
  work: () => Promise<Response>
): Promise<Response> {
  if (!(await records.claimPeople(organizationId))) {
    return refuse(409, "Someone else is changing people right now. Try again in a moment.")
  }

  try {
    return await work()
  } finally {
    // It ends by itself, so this isn't worth an error.
    await attempted(records.releasePeople(organizationId))
  }
}
