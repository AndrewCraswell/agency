import type { CompanyProjects, ProjectSummary, TeamDetails } from "@better-apps/refracto/review/model"
import {
  describeTeam,
  findProjects,
  sortProjects,
  type Team,
  type TeamOptions
} from "@better-apps/refracto/review/projects"
import type { Person } from "./companyRecords.ts"
import type { ProjectState } from "./database/schema.ts"
import {
  listCompanies,
  type CompanyProject,
  type CompanyWithProjects,
  type ListCompaniesOptions
} from "./listCompanies.ts"

/** Before anyone has counted a project's runs, it looks like one without any. */
const UNKNOWN: ProjectState = { newestRun: null, waiting: null, storyCount: null, pictures: [] }

/** Answers the pages with someone's projects. Only what they can open is in there, and counts. */
export interface ProjectLists {
  /** With a text, only what matches it. `openId` is the project that the rest of the app shows. */
  list(person: Person, text: string, openId: string | null): Promise<readonly CompanyProjects[]>
  /** One team with all its projects. Returns null for a team that they don't see. */
  loadTeam(person: Person, teamId: string, openId: string | null): Promise<TeamDetails | null>
}

interface TeamWithProjects {
  team: Team
  projects: readonly CompanyProject[]
}

export function projectLists(options: Omit<ListCompaniesOptions, "person">): ProjectLists {
  return {
    async list(person, text, openId) {
      const companies = await listCompanies({ ...options, person })

      return companies.map((company) => {
        const { id, name, projects } = company
        const teams = listTeams(company).map((one) => describe(one, openId, { text }))
        const everything = projects.map((project) => summarize(project, openId))

        return {
          id,
          name,
          canCreate: canCreateIn(company),
          teams,
          projects: teams.length === 0 ? sortProjects(findProjects(everything, text)) : []
        }
      })
    },
    async loadTeam(person, teamId, openId) {
      const companies = await listCompanies({ ...options, person })

      const [found] = companies.flatMap((company) =>
        listTeams(company)
          .filter(({ team }) => team.id === teamId)
          .map((one) => ({ ...describe(one, openId, { showsAll: true }), canCreate: canCreateIn(company) }))
      )

      return found ?? null
    }
  }
}

/** Someone's own teams come first, and everything that is in no team comes last. */
function listTeams({ id, teams, projects }: CompanyWithProjects): readonly TeamWithProjects[] {
  const inTeams = teams.map((team) => ({ team, projects: projects.filter(({ teamIds }) => teamIds.includes(team.id)) }))
  const others = projects.filter(({ teamIds }) => teamIds.length === 0)
  // Someone can work in two companies, so each one needs an ID of its own for this.
  const none = { id: `${id}-none`, name: null, position: 0, isMine: false, people: [] }

  return [
    ...inTeams.filter(({ team }) => team.isMine),
    ...inTeams.filter(({ team }) => !team.isMine),
    ...(teams.length > 0 && others.length > 0 ? [{ team: none, projects: others }] : [])
  ]
}

function describe({ team, projects }: TeamWithProjects, openId: string | null, options: TeamOptions) {
  return describeTeam(
    team,
    projects.map((project) => summarize(project, openId)),
    options
  )
}

function summarize({ id, name, repository, folder, state }: CompanyProject, openId: string | null): ProjectSummary {
  return { id, name, repository, folder: folder || null, ...(state ?? UNKNOWN), isOpen: id === openId }
}

/** Guests only have a role in single projects. */
const canCreateIn = ({ role }: CompanyWithProjects) => role === "admin" || role === "reviewer"
