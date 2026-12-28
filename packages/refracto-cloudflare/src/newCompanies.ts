import type { NewCompanyOptions } from "@better-apps/refracto/review/model"
import { newCompanySchema } from "@better-apps/refracto/review/schemas"
import { attempted } from "./attempted.ts"
import { createCompany, type CreateCompanyOptions } from "./createCompany.ts"
import { answerPage, INVITATION_LINK, readInvitationToken } from "./invitationLink.ts"
import { invitations, type InvitationsOptions } from "./invitations.ts"
import { notBuilt } from "./notBuilt.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import { readPart } from "./readPart.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const OPTIONS = "/api/new-company"
const COMPANIES = "/api/companies"

const JOINING = /^\/api\/companies\/[^/]+\/join$/
const ACCEPTING = /^\/api\/invitations\/([^/]+)\/accept$/

/** Refracto can't offer any by itself, because no company has proven that an email domain is its own. */
const NO_COMPANIES: NewCompanyOptions["companies"] = []

export interface NewCompaniesOptions {
  workos: CreateCompanyOptions["workos"]
  records: CreateCompanyOptions["records"] & InvitationsOptions["records"]
}

/** Answers the page for someone who isn't in a company yet. */
export interface NewCompanies {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer): Promise<Response | null>
  /** Finds the page for someone who opens the link from their email. Returns null for every other address. */
  findPage(url: URL, reviewer: Reviewer): Promise<string | null>
}

export function newCompanies({ workos, records }: NewCompaniesOptions): NewCompanies {
  const links = invitations({ workos, records })

  async function describeOptions(token: string | null, person: Reviewer): Promise<Response> {
    const invitation = token ? await links.describe(token, person) : null
    const options: NewCompanyOptions = { invitation, companies: NO_COMPANIES }

    return Response.json(options)
  }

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
        return orNotAnswering(describeOptions(searchParams.get("invitation"), reviewer))
      }

      if (request.method === "POST" && pathname === COMPANIES) {
        return create(request, reviewer)
      }

      const [, part] = ACCEPTING.exec(pathname) ?? []
      const token = part && readPart(part)

      if (request.method === "POST" && token) {
        return orNotAnswering(links.accept(token, reviewer))
      }

      return request.method === "POST" && JOINING.test(pathname) ? notBuilt("joiningCompanies") : null
    },
    async findPage(url, reviewer) {
      const token = url.pathname === INVITATION_LINK ? readInvitationToken(url) : null

      if (!token) {
        return null
      }

      const page = await attempted(links.findPage(token, reviewer))

      // The page itself asks again, and says what is wrong.
      return page instanceof Error ? answerPage(token) : page
    }
  }
}

async function orNotAnswering(answer: Promise<Response>): Promise<Response> {
  const found = await attempted(answer)

  if (found instanceof Error) {
    console.error("Nobody could read or accept an invitation.", found)

    return refuse(503, NOT_ANSWERING)
  }

  return found
}
