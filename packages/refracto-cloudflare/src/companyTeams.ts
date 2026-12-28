import type { TeamSummary } from "@better-apps/refracto/review/model"
import { pickPictures } from "@better-apps/refracto/review/projects"
import type { CompanyRecords, Project } from "./companyRecords.ts"
import { summarize } from "./projectLists.ts"
import { decideRole, type Role } from "./role.ts"
import type { Reviewer } from "./signIn.ts"

/** Someone who looks at the company that has the open project. */
export interface CompanyLook {
  company: Pick<Project, "organizationId" | "organizationName" | "workosOrganizationId">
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

  const teamsWithProjects = teams.map(({ hasAllProjects, userIds, ...team }) => {
    const itsProjects = new Set(
      found.teamProjects.filter(({ teamId }) => teamId === team.id).map(({ projectId }) => projectId)
    )

    const visible = projects.filter(({ id }) => hasAllProjects || itsProjects.has(id))

    const summary: TeamSummary = {
      ...team,
      people: found.teamPeople.filter(({ teamId }) => teamId === team.id).map(({ id, name }) => ({ id, name })),
      peopleCount: userIds.length,
      projectCount: hasAllProjects ? null : visible.length,
      pictures: pickPictures(visible)
    }

    return { summary, userIds, isVisible: role === "admin" || team.isMine || visible.length > 0 }
  })

  return { projects, teams: teamsWithProjects.filter(({ isVisible }) => isVisible) }
}
