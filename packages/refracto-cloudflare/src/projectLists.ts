import type { OrganizationProjects, ProjectSummary, TeamDetails } from "@better-apps/refracto/review/model"
import {
  describeTeam,
  findProjects,
  sortProjects,
  type Team,
  type TeamOptions
} from "@better-apps/refracto/review/projects"
import { attempted } from "./attempted.ts"
import type { ProjectState } from "./database/schema.ts"
import {
  listOrganizations,
  type OrganizationProject,
  type OrganizationWithProjects,
  type ListOrganizationsOptions
} from "./listOrganizations.ts"
import type { Person } from "./organizationRecords.ts"

/** Before anyone has counted a project's runs, it looks like one without any. */
const UNKNOWN: ProjectState = { newestRun: null, waiting: null, storyCount: null, pictures: [] }

/** Answers the pages with someone's projects. Only what they can open is in there, and counts. */
export interface ProjectLists {
  list(look: Look, filter?: ProjectFilter): Promise<readonly OrganizationProjects[]>
  /** One team with all its projects. Returns null for a team that they don't see. */
  loadTeam(look: Look, teamId: string, check?: RunCheck): Promise<TeamDetails | null>
}

/**
 * When to look for runs that the saved states don't have yet. `after` answers at once, so only the next answer has them.
 * `before` waits for them. `never` is for a page that asks again with `before`: a project only gets checked once a minute, so
 * the first of its two questions has to leave that to the second.
 */
export type RunCheck = "after" | "before" | "never"

export interface ProjectFilter {
  /** Only what has this text in its name. */
  text?: string
  /** Only the projects of this repository. Then a team has all of them, and not just the first few. */
  repository?: RepositoryPlace | null
  /** With `before`, a team has all of its projects too, so that a page can update whichever of them it shows. */
  check?: RunCheck
}

export interface RepositoryPlace {
  /** Such as `github.com`. Null when someone's computer has its own name for it. */
  host: string | null
  /** Such as `contoso/shop`. */
  path: string
}

/** Keeps the server awake for work that nobody waits for. The work never rejects. */
export type DoLater = (work: Promise<void>) => void

export interface Look {
  person: Person
  /** The project that the rest of the app shows. */
  openId: string | null
  doLater: DoLater
}

export interface ProjectListsOptions extends Omit<ListOrganizationsOptions, "person"> {
  /** Looks for runs that the saved states don't have yet. */
  checkRuns(this: void, projectIds: readonly string[]): Promise<void>
  /** Goes on with deleting the files of projects that are gone. It never rejects. */
  cleanUp(this: void): Promise<void>
}

interface TeamWithProjects {
  team: Team
  projects: readonly OrganizationProject[]
}

export function projectLists(options: ProjectListsOptions): ProjectLists {
  async function findOrganizations({ person, doLater }: Look, check: RunCheck) {
    const find = async () => listOrganizations({ ...options, person })
    const organizations = await find()

    if (check === "never") {
      return organizations
    }

    const checked = checkAll(organizations.flatMap(({ projects }) => projects.map(({ id }) => id)))
    // The check goes on when someone leaves the page before the answer is there.
    doLater(checked)
    doLater(options.cleanUp())

    if (check === "after") {
      return organizations
    }

    await checked

    return find()
  }

  async function checkAll(projectIds: readonly string[]) {
    const result = await attempted(options.checkRuns(projectIds))

    if (result instanceof Error) {
      console.error("The list of projects can miss new runs.", result)
    }
  }

  return {
    async list(look, { text = "", repository = null, check = "after" } = {}) {
      const { openId } = look
      const organizations = await findOrganizations(look, check)
      const showsAll = repository !== null || check === "before"

      return organizations.map((organization) => {
        const { id, name } = organization
        const projects = organization.projects.filter((project) => repository === null || isIn(project, repository))

        const teams = listTeams({ ...organization, projects }).map((one) => describe(one, openId, { text, showsAll }))

        const everything = projects.map((project) => summarize(project, openId))

        return {
          id,
          name,
          canCreate: canCreateIn(organization),
          teams,
          projects: teams.length === 0 ? sortProjects(findProjects(everything, text)) : []
        }
      })
    },
    async loadTeam(look, teamId, check = "after") {
      const { openId } = look
      const organizations = await findOrganizations(look, check)

      const [found] = organizations.flatMap((organization) =>
        listTeams(organization)
          .filter(({ team }) => team.id === teamId)
          .map((one) => ({ ...describe(one, openId, { showsAll: true }), canCreate: canCreateIn(organization) }))
      )

      return found ?? null
    }
  }
}

/** The services that keep repositories don't care about the case of a name. */
const isIn = (project: OrganizationProject, { host, path }: RepositoryPlace) =>
  (host === null || project.host === host.toLowerCase()) && project.repository.toLowerCase() === path.toLowerCase()

/** Someone's own teams come first, and everything that is in no team comes last. */
function listTeams({ id, teams, projects }: OrganizationWithProjects): readonly TeamWithProjects[] {
  const inTeams = teams.map((team) => ({ team, projects: projects.filter(({ teamIds }) => teamIds.includes(team.id)) }))
  const others = projects.filter(({ teamIds }) => teamIds.length === 0)
  // Someone can work in two organizations, so each one needs an ID of its own for this.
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
  { id, name, repository, folder, canSetUp, state }: OrganizationProject,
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
const canCreateIn = ({ role }: OrganizationWithProjects) => role === "admin" || role === "reviewer"
