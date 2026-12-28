import type { ProjectState } from "./database/schema.ts"
import type { Members } from "./members.ts"
import type { OrganizationRecords, Person } from "./organizationRecords.ts"
import { decideOrganizationRole, decideRole, decideSetupRole, type Role } from "./role.ts"

export interface OrganizationProject {
  id: string
  name: string
  /** Where its repository is, such as `github.com`. */
  host: string
  /** The service's own ID, which stays when the repository gets another name. */
  repositoryId: string
  /** Such as `contoso/shop`. It can be an older name. */
  repository: string
  folder: string
  role: Role
  canSetUp: boolean
  /** Null before anyone has counted its runs. */
  state: ProjectState | null
  /** Only teams that the organization's list has. */
  teamIds: readonly string[]
}

export interface OrganizationTeam {
  id: string
  name: string
  /** Its place among the organization's teams. It is the same for everyone, so it can have gaps. */
  position: number
  /** Whether the person who is looking is in it. */
  isMine: boolean
  /** The first few by name, of those whose name is known. */
  people: readonly { id: string; name: string }[]
}

export interface OrganizationWithProjects {
  id: string
  name: string
  /** Null for guests, who only have a role in some of the projects. */
  role: Role | null
  teams: readonly OrganizationTeam[]
  projects: readonly OrganizationProject[]
}

export interface ListOrganizationsOptions {
  person: Person
  members: Pick<Members, "listRoles">
  records: Pick<OrganizationRecords, "findOrganizations">
}

/**
 * Lists every organization where someone works or is a guest, with the projects that they can open there. A team
 * without any of those isn't in the list, because its name could tell about a project that they shouldn't know. Guests
 * see no teams at all.
 */
export async function listOrganizations(
  options: ListOrganizationsOptions
): Promise<readonly OrganizationWithProjects[]> {
  const { person, members, records } = options
  const roles = await members.listRoles(person.id)
  const found = await records.findOrganizations(person, Array.from(roles.keys()))

  const projectsOf = Map.groupBy(found.projects, ({ organizationId }) => organizationId)
  const teamsOf = Map.groupBy(found.teams, ({ organizationId }) => organizationId)
  const teamIdsOf = Map.groupBy(found.teamProjects, ({ projectId }) => projectId)
  const peopleOf = Map.groupBy(found.teamPeople, ({ teamId }) => teamId)

  return found.organizations.flatMap(({ id, workosId, name, ...grants }) => {
    const role = decideOrganizationRole(roles.get(workosId) ?? null, grants)
    const teams = role ? (teamsOf.get(id) ?? []) : []

    const projects = (projectsOf.get(id) ?? []).flatMap((project): OrganizationProject[] => {
      const projectRole = decideRole(role, project)

      if (!projectRole) {
        return []
      }

      const { id: projectId, name: projectName, host, repositoryId, repository, folder, state } = project
      const place = { host, repositoryId, repository, folder }
      const setupRole = decideSetupRole(role, project)
      const canSetUp = setupRole === "admin" || setupRole === "reviewer"
      const itsTeams = new Set((teamIdsOf.get(project.id) ?? []).map(({ teamId }) => teamId))
      const teamIds = teams.map((team) => team.id).filter((team) => itsTeams.has(team))

      return [{ id: projectId, name: projectName, ...place, role: projectRole, canSetUp, state, teamIds }]
    })

    const shown = new Set(projects.flatMap(({ teamIds }) => teamIds))

    const shownTeams = teams
      .filter((team) => shown.has(team.id))
      .map((team) => ({
        id: team.id,
        name: team.name,
        position: team.position,
        isMine: team.isMine,
        people: (peopleOf.get(team.id) ?? []).map((person) => ({ id: person.id, name: person.name }))
      }))

    return role || projects.length > 0 ? [{ id, name, role, teams: shownTeams, projects }] : []
  })
}
