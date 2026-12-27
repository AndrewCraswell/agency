import type { CompanyRecords, Person } from "./companyRecords.ts"
import type { Members } from "./members.ts"
import { decideRole, type Role } from "./role.ts"

export interface CompanyProject {
  id: string
  name: string
  /** Such as `contoso/shop`. */
  repository: string
  folder: string
  role: Role
  /** Only teams that the company's list has. */
  teamIds: readonly string[]
}

export interface CompanyTeam {
  id: string
  name: string
  /** Whether the person who is looking is in it. */
  isMine: boolean
  /** Both only count what this person can open. */
  projectCount: number
  repositoryCount: number
}

export interface CompanyWithProjects {
  id: string
  name: string
  /** Null for guests, who only have a role in some of the projects. */
  role: Role | null
  teams: readonly CompanyTeam[]
  projects: readonly CompanyProject[]
}

export interface ListCompaniesOptions {
  person: Person
  members: Pick<Members, "listRoles">
  records: Pick<CompanyRecords, "findCompanies">
}

/**
 * Lists every company where someone works or is a guest, with the projects that they can open there. A team without any of those
 * isn't in the list, because its name could tell about a project that they shouldn't know. Guests see no teams at all.
 */
export async function listCompanies(options: ListCompaniesOptions): Promise<readonly CompanyWithProjects[]> {
  const { person, members, records } = options
  const roles = await members.listRoles(person.id)
  const found = await records.findCompanies(person, Array.from(roles.keys()))

  const projectsOf = Map.groupBy(found.projects, ({ organizationId }) => organizationId)
  const teamsOf = Map.groupBy(found.teams, ({ projectId }) => projectId)

  return found.companies.flatMap(({ id, workosId, name, isRemoved }) => {
    const role = isRemoved ? null : (roles.get(workosId) ?? null)

    const projects = (projectsOf.get(id) ?? []).flatMap((project) => {
      const projectRole = decideRole(role, project)
      const teams = role ? (teamsOf.get(project.id) ?? []) : []

      return projectRole ? [{ ...project, role: projectRole, teams }] : []
    })

    return role || projects.length > 0
      ? [{ id, name, role, teams: countByTeam(projects), projects: projects.map(describeProject) }]
      : []
  })
}

type FoundProject = Awaited<ReturnType<CompanyRecords["findCompanies"]>>["projects"][number]

type FoundTeam = Pick<CompanyTeam, "id" | "name" | "isMine">

type OpenProject = FoundProject & { role: Role; teams: readonly FoundTeam[] }

function describeProject({ id, name, repository, folder, role, teams }: OpenProject): CompanyProject {
  return { id, name, repository, folder, role, teamIds: teams.map((team) => team.id) }
}

function countByTeam(projects: readonly OpenProject[]): readonly CompanyTeam[] {
  const shares = projects.flatMap(({ teams, host, repositoryId }) =>
    teams.map(({ id, name, isMine }) => ({ id, name, isMine, repository: JSON.stringify([host, repositoryId]) }))
  )

  return Array.from(Map.groupBy(shares, ({ id }) => id).values(), (theirs) => {
    const { id, name, isMine } = theirs[0]!
    const repositoryCount = new Set(theirs.map(({ repository }) => repository)).size

    return { id, name, isMine, projectCount: theirs.length, repositoryCount }
  }).toSorted((one, other) => one.name.localeCompare(other.name, "en"))
}
