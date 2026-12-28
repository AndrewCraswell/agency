import type { OrganizationTeamDetails, OrganizationTeams, PeopleSearch } from "@better-apps/refracto/review/model"
import {
  deletedTeamSchema,
  newTeamSchema,
  personIdsSchema,
  projectIdsSchema,
  teamNameSchema
} from "@better-apps/refracto/review/schemas"
import { holdOrganization, type ClaimRecords } from "./claims.ts"
import { organizationMembers, type OrganizationMembersOptions } from "./organizationMembers.ts"
import type { OrganizationRecords } from "./organizationRecords.ts"
import { readOrganizationTeams, type OrganizationLook } from "./organizationTeams.ts"
import { refuse } from "./sameSite.ts"

const NO_TEAM = "There is no such team, or you can’t see it."
const NO_NAME = "Enter a name for the team."
const NOTHING_CHOSEN = "Choose at least one."
const PERSON_GONE = "One of these people isn’t in the organization anymore. Choose the people again."
const PROJECT_GONE = "One of these projects is gone. Choose the projects again."
const ONLY_YOURSELF = "Only admins can take someone else out of a team."

const MOST_PEOPLE = 20

export interface OrganizationTeamPagesOptions extends OrganizationMembersOptions {
  records: ClaimRecords &
    OrganizationMembersOptions["records"] &
    Pick<
      OrganizationRecords,
      | "addTeam"
      | "addTeamPeople"
      | "addTeamProjects"
      | "deleteTeam"
      | "findOrganizations"
      | "listTeams"
      | "removeTeamPerson"
      | "removeTeamProject"
      | "renameTeam"
      | "savePeople"
    >
}

/**
 * The teams of an organization. Everyone sees those that `readOrganizationTeams` shows them, and only admins change
 * them.
 */
export function organizationTeamPages({ workos, records }: OrganizationTeamPagesOptions) {
  const { readEveryone } = organizationMembers({ workos, records })

  async function findTeam(look: OrganizationLook, id: string) {
    const { teams } = await readOrganizationTeams(records, look)

    return teams.find(({ summary }) => summary.id === id) ?? null
  }

  async function list(look: OrganizationLook): Promise<Response> {
    const { teams } = await readOrganizationTeams(records, look)

    const answer: OrganizationTeams = {
      organization: look.organization.organizationName,
      teams: teams.map(({ summary }) => summary),
      canChange: look.role === "admin"
    }

    return Response.json(answer)
  }

  async function show(look: OrganizationLook, id: string): Promise<Response> {
    const [team, { members }] = await Promise.all([findTeam(look, id), readEveryone(look)])

    if (!team) {
      return refuse(404, NO_TEAM)
    }

    const { name, position, isMine, projectCount } = team.summary

    const answer: OrganizationTeamDetails = {
      id,
      name,
      organization: look.organization.organizationName,
      position,
      isMine,
      people: members
        .filter((member) => team.userIds.includes(member.id))
        .toSorted((one, other) => one.name.localeCompare(other.name, "en"))
        .map((member) => ({
          person: { id: member.id, name: member.name, email: member.email },
          role: member.role
        })),
      hasAllProjects: projectCount === null,
      projects: team.projects.map((project) => ({ ...project, approval: "can" })),
      canChange: look.role === "admin"
    }

    return Response.json(answer)
  }

  /** Only changes something when no other team has the name. Capital letters make no difference. */
  function holdName(
    { organization, person }: OrganizationLook,
    { name, ownId }: { name: string; ownId?: string },
    work: () => Promise<Response>
  ): Promise<Response> {
    return holdOrganization(records, organization.organizationId, async (keep) => {
      const teams = await records.listTeams(organization.organizationId, person.id)

      if (teams.some((team) => team.id !== ownId && team.name.toLowerCase() === name.toLowerCase())) {
        return refuse(409, `There is already a team called ${name}.`)
      }

      await keep()

      return work()
    })
  }

  /** Returns null when one of them isn't in the organization. */
  async function findPeople(look: OrganizationLook, ids: readonly string[]) {
    const { members } = await readEveryone(look)
    const chosen = members.filter(({ id }) => ids.includes(id))

    return chosen.length === new Set(ids).size ? chosen : null
  }

  async function hasProjects(look: OrganizationLook, ids: readonly string[]): Promise<boolean> {
    const { projects } = await readOrganizationTeams(records, look)

    return ids.every((id) => projects.some((project) => project.id === id))
  }

  async function create(look: OrganizationLook, request: Request): Promise<Response> {
    const { data: asked } = newTeamSchema.safeParse(await readJson(request))

    if (!asked) {
      return refuse(400, NO_NAME)
    }

    const { name, personIds, projectIds } = asked

    const [people, isComplete] = await Promise.all([findPeople(look, personIds), hasProjects(look, projectIds)])

    if (!people) {
      return refuse(409, PERSON_GONE)
    }

    if (!isComplete) {
      return refuse(409, PROJECT_GONE)
    }

    return holdName(look, { name }, async () => {
      await records.savePeople(people)

      const teamId = await records.addTeam({
        organizationId: look.organization.organizationId,
        name,
        people: people.map(({ id }) => id),
        projects: projectIds
      })

      return Response.json({ teamId })
    })
  }

  async function rename(look: OrganizationLook, id: string, request: Request): Promise<Response> {
    const { data: asked } = teamNameSchema.safeParse(await readJson(request))

    if (!asked) {
      return refuse(400, NO_NAME)
    }

    return holdName(look, { name: asked.name, ownId: id }, () =>
      changed(records.renameTeam(look.organization.organizationId, id, asked.name))
    )
  }

  async function remove(look: OrganizationLook, id: string, request: Request): Promise<Response> {
    const { data: asked } = deletedTeamSchema.safeParse(await readJson(request))

    return asked
      ? changed(records.deleteTeam(look.organization.organizationId, id, asked.opensTo))
      : refuse(400, "Choose who can open the team’s projects then.")
  }

  async function addPeople(look: OrganizationLook, id: string, request: Request): Promise<Response> {
    const { data: asked } = personIdsSchema.safeParse(await readJson(request))

    if (!asked?.personIds.length) {
      return refuse(400, NOTHING_CHOSEN)
    }

    const people = await findPeople(look, asked.personIds)

    if (!people) {
      return refuse(409, PERSON_GONE)
    }

    // Teams show names, and someone who has never signed in has none here yet.
    await records.savePeople(people)

    return changed(
      records.addTeamPeople(
        look.organization.organizationId,
        id,
        people.map((person) => person.id)
      )
    )
  }

  async function addProjects(look: OrganizationLook, id: string, request: Request): Promise<Response> {
    const { data: asked } = projectIdsSchema.safeParse(await readJson(request))

    if (!asked?.projectIds.length) {
      return refuse(400, NOTHING_CHOSEN)
    }

    return (await hasProjects(look, asked.projectIds))
      ? changed(records.addTeamProjects(look.organization.organizationId, id, asked.projectIds))
      : refuse(409, PROJECT_GONE)
  }

  /** Everyone can leave their own teams. */
  async function removePerson(look: OrganizationLook, id: string, personId: string): Promise<Response> {
    if (look.role !== "admin" && personId !== look.person.id) {
      return refuse(403, ONLY_YOURSELF)
    }

    return changed(records.removeTeamPerson(look.organization.organizationId, id, personId))
  }

  const removeProject = (look: OrganizationLook, id: string, projectId: string) =>
    changed(records.removeTeamProject(look.organization.organizationId, id, projectId))

  /** Only does the work for a team that the person can see. */
  const inTeam =
    (id: string, work: (look: OrganizationLook) => Promise<Response>) =>
    async (look: OrganizationLook): Promise<Response> =>
      (await findTeam(look, id)) ? work(look) : refuse(404, NO_TEAM)

  /** Finds people in the organization by the start of one of their names. */
  async function search(look: OrganizationLook, text: string): Promise<Response> {
    const [{ members }, { teams }] = await Promise.all([
      readEveryone(look),
      // Everyone here can see who is in the organization, but not which teams there are. So nothing in the answer is
      // about teams.
      readOrganizationTeams(records, { ...look, role: "admin" })
    ])

    const start = ` ${text.trim().toLowerCase()}`
    const found = members.filter(({ name }) => ` ${name.toLowerCase()}`.includes(start))

    const canOpen = (userId: string, role: OrganizationLook["role"]) =>
      role === "admin" ||
      look.organization.isOpenToEveryone ||
      teams.some(
        ({ summary, userIds, projects }) =>
          userIds.includes(userId) &&
          (summary.projectCount === null || projects.some(({ id }) => id === look.organization.id))
      )

    const answer: PeopleSearch = {
      people: found
        .toSorted((one, other) => one.name.localeCompare(other.name, "en"))
        .slice(0, MOST_PEOPLE)
        .map(({ id, name, email, role }) => ({
          id,
          name,
          email,
          job: null,
          group: null,
          owns: [],
          canOpenProject: canOpen(id, role)
        })),
      groups: [],
      count: found.length
    }

    return Response.json(answer)
  }

  return { list, show, create, rename, remove, addPeople, addProjects, removePerson, removeProject, inTeam, search }
}

const readJson = async (request: Request) => request.json().catch(() => null)

async function changed(work: Promise<void>): Promise<Response> {
  await work

  return Response.json({})
}
