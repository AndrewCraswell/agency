import type { TeamSummary } from "@better-apps/refracto/review/model"
import { describeChoice, pickPictures } from "@better-apps/refracto/review/projects"
import type { CompanyRecords, Project } from "./companyRecords.ts"
import { summarize } from "./projectLists.ts"
import { decideRole, type Role } from "./role.ts"
import type { Reviewer } from "./signIn.ts"

/** Someone who looks at the company that has the open project. */
export interface CompanyLook {
  /** The open project, with its company. */
  company: Pick<Project, "id" | "isOpenToEveryone" | "organizationId" | "organizationName" | "workosOrganizationId">
  person: Reviewer
  role: Role
}

export type VisibleTeams = Awaited<ReturnType<typeof readCompanyTeams>>

/**
 * Reads the teams and the projects of a company. Admins see all of them. For everyone else, a team is only there when they are
 * in it, or can open something in it, because its name could tell about a project that they shouldn't know.
 */
export async function readCompanyTeams(
  records: Pick<CompanyRecords, "findCompanies" | "listTeams">,
  { company, person, role }: CompanyLook
) {
  const [found, teams] = await Promise.all([
    records.findCompanies(person, [company.workosOrganizationId]),
    records.listTeams(company.organizationId, person.id)
  ])

  const projects = found.projects.flatMap((project) => {
    const projectRole = project.organizationId === company.organizationId ? decideRole(role, project) : null

    return projectRole ? [summarize({ ...project, role: projectRole, canSetUp: false, teamIds: [] }, null)] : []
  })

  const openToEveryone = new Set(found.projects.filter(({ isOpenToEveryone }) => isOpenToEveryone).map(({ id }) => id))

  const isOpenedBy = (teamId: string, projectId: string) =>
    found.teamProjects.some((share) => share.teamId === teamId && share.projectId === projectId)

  /** Whether only admins could open a project without this team. */
  const isOnlyIn = (teamId: string, projectId: string) =>
    !openToEveryone.has(projectId) &&
    !teams.some(({ id, hasAllProjects }) => id !== teamId && (hasAllProjects || isOpenedBy(id, projectId)))

  const teamsWithProjects = teams.map(({ hasAllProjects, userIds, ...team }) => {
    const visible = projects.filter(({ id }) => hasAllProjects || isOpenedBy(team.id, id))

    const summary: TeamSummary = {
      ...team,
      people: found.teamPeople.filter(({ teamId }) => teamId === team.id).map(({ id, name }) => ({ id, name })),
      peopleCount: userIds.length,
      projectCount: hasAllProjects ? null : visible.length,
      pictures: pickPictures(visible)
    }

    const itsProjects = hasAllProjects
      ? []
      : visible.map((project) => ({ ...describeChoice(project), isOnlyHere: isOnlyIn(team.id, project.id) }))

    return { summary, userIds, projects: itsProjects, isVisible: role === "admin" || team.isMine || visible.length > 0 }
  })

  return { projects, teams: teamsWithProjects.filter(({ isVisible }) => isVisible) }
}
