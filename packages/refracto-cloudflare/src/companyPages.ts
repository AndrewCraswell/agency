import type { CompanyDetails, CompanyTeams, ProjectChoice } from "@better-apps/refracto/review/model"
import { describeChoice } from "@better-apps/refracto/review/projects"
import type { WorkOS } from "@workos-inc/node"
import { attempted } from "./attempted.ts"
import { companyPeople, type CompanyPeopleOptions } from "./companyPeople.ts"
import type { CompanyRecords } from "./companyRecords.ts"
import { readCompanyTeams, type CompanyLook, type VisibleTeams } from "./companyTeams.ts"
import type { Members } from "./members.ts"
import { notBuilt } from "./notBuilt.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import { readPart } from "./readPart.ts"
import { decideCompanyRole } from "./role.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const COMPANY = "/api/company"
const PROJECTS = "/api/company/projects"
const TEAMS = "/api/teams"

/** Everyone, one person or invitation, and the email of an invitation. */
const PEOPLE = /^\/api\/company\/people(?:\/([^/]+)(\/invitation)?)?$/

const NO_COMPANY = "There is no such project, or you aren’t in its company."
const ONLY_ADMINS = "Only admins can do this."

export interface CompanyPagesOptions {
  workos: Pick<WorkOS, "organizations" | "userManagement">
  records: CompanyPeopleOptions["records"] & Pick<CompanyRecords, "findGrants" | "findProject">
  members: Pick<Members, "findRole">
}

/** Answers for the company that has the open project: its name, what is in it, and its people. */
export interface CompanyPages {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer, projectId: string): Promise<Response | null>
}

export function companyPages({ workos, records, members }: CompanyPagesOptions): CompanyPages {
  const people = companyPeople({ workos, records })

  /** Guests, people who come through the repository, and people who haven't joined yet aren't in the company. */
  async function findLook(projectId: string, person: Reviewer): Promise<CompanyLook | null> {
    const company = await records.findProject(projectId)

    if (!company) {
      return null
    }

    const [grants, workosRole] = await Promise.all([
      records.findGrants(projectId, person),
      members.findRole(person.id, company.workosOrganizationId)
    ])

    const role = grants && decideCompanyRole(workosRole === "inactive" ? null : workosRole, grants)

    return role ? { company, person, role } : null
  }

  async function loadCompany({ company }: CompanyLook): Promise<CompanyDetails> {
    const { domains } = await workos.organizations.getOrganization(company.workosOrganizationId)

    return {
      id: company.organizationId,
      name: company.organizationName,
      domains: domains
        .filter(({ state }) => state === "verified")
        .map(({ domain }) => ({ name: domain, state: "verified", checkedAt: null, record: null, isShared: false })),
      // People whom WorkOS adds by itself have no role that Refracto knows, so they can only look.
      newPeopleRole: "viewer",
      canChange: false
    }
  }

  const listTeams = async (look: CompanyLook): Promise<CompanyTeams> => ({
    company: look.company.organizationName,
    teams: (await readCompanyTeams(records, look)).teams.map(({ summary }) => summary),
    canChange: look.role === "admin"
  })

  const listProjects = ({ projects }: VisibleTeams): readonly ProjectChoice[] => projects.map(describeChoice)

  /** Returns null for what this doesn't answer. */
  function find(request: Request): ((look: CompanyLook) => Promise<Response>) | null {
    const { pathname } = new URL(request.url)
    const [isPeople, part, isEmail] = PEOPLE.exec(pathname) ?? []

    if (isPeople) {
      const id = part && readPart(part)

      return id === null ? null : answerPeople(request, id, Boolean(isEmail))
    }

    if (request.method !== "GET") {
      return null
    }

    return (
      new Map<string, (look: CompanyLook) => Promise<Response>>([
        [COMPANY, async (look) => Response.json(await loadCompany(look))],
        [TEAMS, async (look) => Response.json(await listTeams(look))],
        [PROJECTS, forAdmins(async (look) => Response.json(listProjects(await readCompanyTeams(records, look))))]
      ]).get(pathname) ?? null
    )
  }

  function answerPeople(request: Request, id: string | undefined, isEmail: boolean) {
    const { method } = request

    if (!id) {
      const everyone = new Map([
        ["GET", people.list],
        ["POST", forAdmins((look) => people.invite(look, request))]
      ])

      return everyone.get(method) ?? null
    }

    if (isEmail) {
      return method === "POST" ? forAdmins((look) => people.sendAgain(look, id)) : null
    }

    if (method === "DELETE") {
      return forAdmins(async (look) => (await people.takeBack(look, id)) ?? notBuilt("changedPeople"))
    }

    return method === "PATCH" ? forAdmins(async () => notBuilt("changedPeople")) : null
  }

  return {
    async answer(request, reviewer, projectId) {
      const answerTo = find(request)

      if (!answerTo) {
        return null
      }

      const answer = await attempted(
        findLook(projectId, reviewer).then((look) => (look ? answerTo(look) : refuse(404, NO_COMPANY)))
      )

      if (answer instanceof Error) {
        console.error("Nobody could read or change a company.", answer)

        return refuse(503, NOT_ANSWERING)
      }

      return answer
    }
  }
}

const forAdmins = (answer: (look: CompanyLook) => Promise<Response>) => async (look: CompanyLook) =>
  look.role === "admin" ? answer(look) : refuse(403, ONLY_ADMINS)
