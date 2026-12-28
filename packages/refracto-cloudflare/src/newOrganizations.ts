import type { NewOrganizationOptions } from "@better-apps/refracto/review/model"
import { newOrganizationSchema } from "@better-apps/refracto/review/schemas"
import { attempted } from "./attempted.ts"
import { createOrganization, type CreateOrganizationOptions } from "./createOrganization.ts"
import { answerPage, INVITATION_LINK, readInvitationToken } from "./invitationLink.ts"
import { invitations, type InvitationsOptions } from "./invitations.ts"
import { newPeople, type NewPeopleOptions } from "./newPeople.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import { readPart } from "./readPart.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const OPTIONS = "/api/new-organization"
const ORGANIZATIONS = "/api/organizations"

const JOINING = /^\/api\/organizations\/([^/]+)\/join$/
const ACCEPTING = /^\/api\/invitations\/([^/]+)\/accept$/

export interface NewOrganizationsOptions {
  workos: CreateOrganizationOptions["workos"]
  records: CreateOrganizationOptions["records"] & InvitationsOptions["records"] & NewPeopleOptions["records"]
}

/** Answers the page for someone who isn't in an organization yet. */
export interface NewOrganizations {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer): Promise<Response | null>
  /** Finds the page for someone who opens the link from their email. Returns null for every other address. */
  findPage(url: URL, reviewer: Reviewer): Promise<string | null>
}

export function newOrganizations({ workos, records }: NewOrganizationsOptions): NewOrganizations {
  const links = invitations({ workos, records })
  const people = newPeople({ workos, records })

  async function describeOptions(token: string | null, person: Reviewer): Promise<Response> {
    const [invitation, organizations] = await Promise.all([
      token ? links.describe(token, person) : null,
      people.listOffers(person)
    ])

    const options: NewOrganizationOptions = { invitation, organizations }

    return Response.json(options)
  }

  async function create(request: Request, founder: Reviewer): Promise<Response> {
    const { data: organization } = newOrganizationSchema.safeParse(await request.json().catch(() => null))

    if (!organization) {
      return refuse(400, "Enter a name for the organization.")
    }

    const organizationId = await attempted(
      createOrganization({ workos, records, name: organization.name, founderId: founder.id })
    )

    if (organizationId instanceof Error) {
      console.error("Nobody could set up an organization.", organizationId)

      return refuse(503, NOT_ANSWERING)
    }

    return Response.json({ organizationId })
  }

  return {
    async answer(request, reviewer) {
      const { pathname, searchParams } = new URL(request.url)

      if (request.method === "GET" && pathname === OPTIONS) {
        return orNotAnswering(describeOptions(searchParams.get("invitation"), reviewer))
      }

      if (request.method === "POST" && pathname === ORGANIZATIONS) {
        return create(request, reviewer)
      }

      if (request.method !== "POST") {
        return null
      }

      const token = readPart(ACCEPTING.exec(pathname)?.[1] ?? "")

      if (token) {
        return orNotAnswering(links.accept(token, reviewer))
      }

      const id = readPart(JOINING.exec(pathname)?.[1] ?? "")

      return id ? orNotAnswering(people.join(reviewer, id)) : null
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
    console.error("Nobody could read what someone can join, or join it.", found)

    return refuse(503, NOT_ANSWERING)
  }

  return found
}
