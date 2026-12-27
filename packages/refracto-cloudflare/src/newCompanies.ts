import type { NewCompanyOptions } from "@better-apps/refracto/review/model"
import { remainingFeatures } from "@better-apps/refracto/review/notImplemented"
import { newCompanySchema } from "@better-apps/refracto/review/schemas"
import { attempted } from "./attempted.ts"
import { createCompany, type CreateCompanyOptions } from "./createCompany.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const OPTIONS = "/api/new-company"
const COMPANIES = "/api/companies"

/** Joining one company, or accepting one invitation. */
const JOINING = /^\/api\/(?:companies\/[^/]+\/join|invitations\/[^/]+\/accept)$/

/** Nobody can send an invitation yet, and no company has proven that an email domain is its own. */
const NOTHING_TO_JOIN: NewCompanyOptions = { invitation: null, companies: [] }

export type NewCompaniesOptions = Pick<CreateCompanyOptions, "records" | "workos">

/** Answers the page for someone who isn't in a company yet. */
export interface NewCompanies {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer): Promise<Response | null>
}

export function newCompanies({ workos, records }: NewCompaniesOptions): NewCompanies {
  async function create(request: Request, founder: Reviewer): Promise<Response> {
    const { data: company } = newCompanySchema.safeParse(await request.json().catch(() => null))

    if (!company) {
      return refuse(400, "Enter a name for the company.")
    }

    const companyId = await attempted(createCompany({ workos, records, name: company.name, founderId: founder.id }))

    if (companyId instanceof Error) {
      console.error("Nobody could set up a company.", companyId)

      return refuse(503, NOT_ANSWERING)
    }

    return Response.json({ companyId })
  }

  return {
    async answer(request, reviewer) {
      const { pathname, searchParams } = new URL(request.url)

      if (request.method === "GET" && pathname === OPTIONS) {
        return searchParams.has("invitation") ? refuseToJoin() : Response.json(NOTHING_TO_JOIN)
      }

      if (request.method === "POST" && pathname === COMPANIES) {
        return create(request, reviewer)
      }

      return request.method === "POST" && JOINING.test(pathname) ? refuseToJoin() : null
    }
  }
}

function refuseToJoin(): Response {
  return Response.json({ message: remainingFeatures.joiningCompanies, feature: "joiningCompanies" }, { status: 501 })
}
