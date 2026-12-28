import type { CompanyProjects, ProjectSummary, TeamDetails } from "@better-apps/refracto/review/model"
import {
  describeTeam,
  findProjects,
  sortProjects,
  type Team,
  type TeamOptions
} from "@better-apps/refracto/review/projects"
import { attempted } from "./attempted.ts"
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
  /** With a text, only what matches it. */
  list(look: Look, text: string): Promise<readonly CompanyProjects[]>
  /** One team with all its projects. Returns null for a team that they don't see. */
  loadTeam(look: Look, teamId: string): Promise<TeamDetails | null>
}

/** Keeps the server awake for work that nobody waits for. The work never rejects. */
export type DoLater = (work: Promise<void>) => void

export interface Look {
  person: Person
  /** The project that the rest of the app shows. */
  openId: string | null
  doLater: DoLater
}

export interface ProjectListsOptions extends Omit<ListCompaniesOptions, "person"> {
  /** Looks for runs that the saved states don't have yet. */
  checkRuns(this: void, projectIds: readonly string[]): Promise<void>
  /** Goes on with deleting the files of projects that are gone. It never rejects. */
  cleanUp(this: void): Promise<void>
}

interface TeamWithProjects {
  team: Team
  projects: readonly CompanyProject[]
}

export function projectLists(options: ProjectListsOptions): ProjectLists {
  /** The answer has the saved states, so it doesn't wait for the storage of every project. The next one has the new states. */
  async function findCompanies({ person, doLater }: Look) {
    const companies = await listCompanies({ ...options, person })
    doLater(checkAll(companies.flatMap(({ projects }) => projects.map(({ id }) => id))))
    doLater(options.cleanUp())

    return companies
  }

  async function checkAll(projectIds: readonly string[]) {
    const result = await attempted(options.checkRuns(projectIds))

    if (result instanceof Error) {
      console.error("The list of projects can miss new runs.", result)
    }
  }

  return {
    async list(look, text) {
      const { openId } = look
      const companies = await findCompanies(look)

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
    async loadTeam(look, teamId) {
      const { openId } = look
      const companies = await findCompanies(look)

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

export function summarize(
  { id, name, repository, folder, canSetUp, state }: CompanyProject,
  openId: string | null
): ProjectSummary {
  return {
    id,
    name,
    repository,
    folder: folder || null,
    ...(state ?? UNKNOWN),
    isOpen: id === openId,
    // For everyone else, the page with the runs says that there are none yet.
    isSettingUp: state?.isSettingUp === true && canSetUp
  }
}

/** Guests only have a role in single projects. */
const canCreateIn = ({ role }: CompanyWithProjects) => role === "admin" || role === "reviewer"
