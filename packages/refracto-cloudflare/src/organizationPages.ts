import type { ProjectChoice } from "@better-apps/refracto/review/model"
import { describeChoice } from "@better-apps/refracto/review/projects"
import type { WorkOS } from "@workos-inc/node"
import { attempted } from "./attempted.ts"
import type { Members } from "./members.ts"
import { notBuilt } from "./notBuilt.ts"
import { organizationPeople, type OrganizationPeopleOptions } from "./organizationPeople.ts"
import type { OrganizationRecords } from "./organizationRecords.ts"
import { organizationSettings, type OrganizationSettingsOptions } from "./organizationSettings.ts"
import { organizationTeamPages, type OrganizationTeamPagesOptions } from "./organizationTeamPages.ts"
import { readOrganizationTeams, type OrganizationLook, type VisibleTeams } from "./organizationTeams.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import { readPart } from "./readPart.ts"
import { decideOrganizationRole, decideRole } from "./role.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const ORGANIZATION = "/api/organization"
const PROJECTS = "/api/organization/projects"
const SEARCH = "/api/people"

/** Everyone, one person or invitation, and the email of an invitation. */
const PEOPLE = /^\/api\/organization\/people(?:\/([^/]+)(\/invitation)?)?$/

/** All teams, one team, and one of its people or projects. */
const TEAMS = /^\/api\/teams(?:\/([^/]+)(?:\/(people|projects)(?:\/([^/]+))?)?)?$/

/** All domains, one domain, and looking for its record again. */
const DOMAINS = /^\/api\/organization\/domains(?:\/([^/]+)(\/check)?)?$/

const NO_ORGANIZATION = "There is no such project, or you aren’t in its organization."
const ONLY_ADMINS = "Only admins can do this."

export interface OrganizationPagesOptions {
  workos: Pick<WorkOS, "organizationDomains" | "organizations" | "userManagement">
  records: OrganizationPeopleOptions["records"] &
    OrganizationTeamPagesOptions["records"] &
    OrganizationSettingsOptions["records"] &
    Pick<OrganizationRecords, "findGrants" | "findProject">
  members: Pick<Members, "findRole">
}

/** Answers for the organization that has the open project: its name, what is in it, and its people. */
export interface OrganizationPages {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer, projectId: string): Promise<Response | null>
}

export function organizationPages({ workos, records, members }: OrganizationPagesOptions): OrganizationPages {
  const people = organizationPeople({ workos, records })
  const teams = organizationTeamPages({ workos, records })
  const settings = organizationSettings({ workos, records })

  /** Guests, people who come through the repository, and people who haven't joined yet aren't in the organization. */
  async function findLook(projectId: string, person: Reviewer): Promise<OrganizationLook | null> {
    const organization = await records.findProject(projectId)

    if (!organization) {
      return null
    }

    const [grants, workosRole] = await Promise.all([
      records.findGrants(projectId, person),
      members.findRole(person.id, organization.workosOrganizationId)
    ])

    const organizationRole = workosRole === "inactive" ? null : workosRole
    const role = grants && decideOrganizationRole(organizationRole, grants)

    // A project that someone can't open looks as if it didn't exist, also when they are in its organization.
    return role && decideRole(organizationRole, grants) ? { organization, person, role } : null
  }

  const listProjects = ({ projects }: VisibleTeams): readonly ProjectChoice[] => projects.map(describeChoice)

  /** Returns null for what this doesn't answer. */
  function find(request: Request): ((look: OrganizationLook) => Promise<Response>) | null {
    const { pathname, searchParams } = new URL(request.url)
    const [isPeople, part, isEmail] = PEOPLE.exec(pathname) ?? []

    if (isPeople) {
      const id = part && readPart(part)

      return id === null ? null : answerPeople(request, id, Boolean(isEmail))
    }

    const [isTeams, ...parts] = TEAMS.exec(pathname) ?? []

    if (isTeams) {
      const [id, kind, item] = parts.map((name) => name && readPart(name))

      return id === null || item === null ? null : answerTeams(request, id, kind, item)
    }

    const [isDomains, name, isCheck] = DOMAINS.exec(pathname) ?? []

    if (isDomains) {
      const domain = name && readPart(name)

      return domain === null ? null : answerDomains(request, domain, Boolean(isCheck))
    }

    if (request.method === "PATCH" && pathname === ORGANIZATION) {
      return forAdmins((look) => settings.change(look, request))
    }

    if (request.method !== "GET") {
      return null
    }

    return (
      new Map<string, (look: OrganizationLook) => Promise<Response>>([
        [ORGANIZATION, settings.show],
        [SEARCH, (look) => teams.search(look, searchParams.get("text") ?? "")],
        [PROJECTS, forAdmins(async (look) => Response.json(listProjects(await readOrganizationTeams(records, look))))]
      ]).get(pathname) ?? null
    )
  }

  function answerDomains(request: Request, name: string | undefined, isCheck: boolean) {
    const { method } = request

    if (!name) {
      return method === "POST" ? forAdmins((look) => settings.addDomain(look, request)) : null
    }

    if (isCheck) {
      return method === "POST" ? forAdmins((look) => settings.checkDomain(look, name)) : null
    }

    return method === "DELETE" ? forAdmins((look) => settings.removeDomain(look, name)) : null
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
      return forAdmins((look) => people.remove(look, id))
    }

    return method === "PATCH" ? forAdmins((look) => people.change(look, id, request)) : null
  }

  function answerTeams(request: Request, id?: string, kind?: string | null, item?: string) {
    const { method } = request

    if (!id) {
      const all = new Map([
        ["GET", teams.list],
        ["POST", forAdmins((look) => teams.create(look, request))]
      ])

      return all.get(method) ?? null
    }

    const changes = new Map<string, (look: OrganizationLook) => Promise<Response>>([
      ["PATCH", (look) => teams.rename(look, id, request)],
      ["DELETE", (look) => teams.remove(look, id, request)],
      ["POST people", (look) => teams.addPeople(look, id, request)],
      ["POST projects", (look) => teams.addProjects(look, id, request)],
      ["PATCH projects item", async () => notBuilt("teamApprovals")],
      ["DELETE projects item", (look) => teams.removeProject(look, id, item ?? "")]
    ])

    const what = [method, kind, item && "item"].filter(Boolean).join(" ")
    const change = changes.get(what)

    if (change) {
      return forAdmins(teams.inTeam(id, change))
    }

    if (what === "DELETE people item") {
      return teams.inTeam(id, (look) => teams.removePerson(look, id, item ?? ""))
    }

    return what === "GET" ? (look: OrganizationLook) => teams.show(look, id) : null
  }

  return {
    async answer(request, reviewer, projectId) {
      const answerTo = find(request)

      if (!answerTo) {
        return null
      }

      const answer = await attempted(
        findLook(projectId, reviewer).then((look) => (look ? answerTo(look) : refuse(404, NO_ORGANIZATION)))
      )

      if (answer instanceof Error) {
        console.error("Nobody could read or change an organization.", answer)

        return refuse(503, NOT_ANSWERING)
      }

      return answer
    }
  }
}

const forAdmins = (answer: (look: OrganizationLook) => Promise<Response>) => async (look: OrganizationLook) =>
  look.role === "admin" ? answer(look) : refuse(403, ONLY_ADMINS)
