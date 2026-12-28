import { range, sortBy, uniqBy } from "es-toolkit"
import type { CompanyRole, ProjectChoice, ProjectSummary, TeamApproval } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { findPerson } from "./demoPeople.ts"

export interface DemoTeam {
  id: string
  name: string
  /** Its position when it was made, which gives it its color. */
  position: number
  people: readonly string[]
}

/** A project, and who can open it. */
export interface PlacedProject {
  project: ProjectSummary
  teamIds: readonly string[]
  isOpenToEveryone: boolean
}

export interface DemoTeams {
  list: () => readonly DemoTeam[]
  isMine: (team: DemoTeam) => boolean
  /** Puts someone into these teams, and takes them out of every other one. */
  setTeamsOf: (personId: string, teamIds: readonly string[]) => void
  /** Throws when a project would wait for a team in which nobody can approve once this person can't, except in some teams. */
  keepApprovers: (personId: string, exceptIds: readonly string[]) => void
  actions: Pick<
    ReviewSource,
    | "addTeamPeople"
    | "addTeamProjects"
    | "createTeam"
    | "deleteTeam"
    | "listCompanyProjects"
    | "listCompanyTeams"
    | "loadCompanyTeam"
    | "removeTeamPerson"
    | "removeTeamProject"
    | "renameTeam"
    | "setTeamApproval"
  >
}

export interface DemoTeamsOptions {
  isCrowded: boolean
  /** The ID of the person who is looking. */
  me: string
  /** What people can do. Everyone who isn't in it reviews. */
  roles: ReadonlyMap<string, CompanyRole>
  /** Everyone who can be in a team. */
  members: ReadonlySet<string>
  readCompany: () => string
  listProjects: () => readonly PlacedProject[]
  placeProject: (id: string, place: Pick<PlacedProject, "isOpenToEveryone" | "teamIds">) => void
}

export const OWN_TEAM = "design-systems"
const CROWD_TEAM_COUNT = 14
const MOST_FACES = 3
const MOST_PICTURES = 4

const TEAMS: readonly Omit<DemoTeam, "position">[] = [
  { id: "booking", name: "Booking", people: ["ada", "daisy", "johnie"] },
  { id: OWN_TEAM, name: "Design systems", people: ["ada", "kat", "mona"] },
  { id: "internal-tools", name: "Internal tools", people: ["robert", "erik", "lydia"] },
  { id: "loyalty", name: "Loyalty", people: ["erik", "kat"] },
  { id: "payments", name: "Payments", people: ["ada", "johnie", "daisy"] },
  { id: "storefront", name: "Storefront", people: ["mona", "johnie", "daisy"] }
]

export const crowdTeamIds = range(CROWD_TEAM_COUNT).map((index) => `team-${index + 1}`)

/** The company's teams. Changes stay until the page is loaded again. */
export function createDemoTeams(options: DemoTeamsOptions): DemoTeams {
  const { isCrowded, me, roles, members, readCompany, listProjects, placeProject } = options

  const crowd = isCrowded
    ? crowdTeamIds.map((id, index) => ({ id, name: `Team ${index + 1}`, people: ["robert"] }))
    : []

  let teams: readonly DemoTeam[] = [...TEAMS, ...crowd].map((team, position) => ({ ...team, position }))
  let madeCount = 0
  /** The projects that wait for a team's approval, as the team's and the project's ID. */
  const needed = new Set([keyOf(OWN_TEAM, "own")])

  const isMine = ({ people }: DemoTeam) => people.includes(me)
  const projectsOf = (id: string) => listProjects().filter(({ teamIds }) => teamIds.includes(id))
  const isOnlyIn = ({ teamIds, isOpenToEveryone }: PlacedProject) => teamIds.length === 1 && !isOpenToEveryone

  function change(id: string, next: (team: DemoTeam) => Partial<DemoTeam>) {
    teams = teams.map((team) => (team.id === id ? { ...team, ...next(team) } : team))
  }

  function refuseTaken(name: string, ownId?: string) {
    if (teams.some((team) => team.id !== ownId && team.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`There is already a team called ${name}.`)
    }
  }

  function refuseStrangers(personIds: readonly string[]) {
    const stranger = personIds.find((id) => !members.has(id))

    if (stranger) {
      throw new Error(`Invite ${findPerson(stranger).name} to ${readCompany()} first.`)
    }
  }

  /** Without anyone who can approve, the team's required projects would wait forever. */
  function refuseLastApprover(id: string, personId: string) {
    const team = teams.find((candidate) => candidate.id === id)
    const isRequired = projectsOf(id).some(({ project }) => needed.has(keyOf(id, project.id)))
    const canApprove = (candidate: string) => roles.get(candidate) !== "viewer"
    const isLeftOut = !team?.people.some((candidate) => candidate !== personId && canApprove(candidate))

    if (team && isRequired && isLeftOut && canApprove(personId)) {
      throw new Error(`Add another reviewer first. Some projects need an approval from ${team.name}.`)
    }
  }

  function keepApprovers(personId: string, exceptIds: readonly string[]) {
    for (const { id, people } of teams) {
      if (people.includes(personId) && !exceptIds.includes(id)) {
        refuseLastApprover(id, personId)
      }
    }
  }

  function addProjects(id: string, projectIds: readonly string[]) {
    for (const { project, teamIds, isOpenToEveryone } of listProjects()) {
      if (projectIds.includes(project.id) && !teamIds.includes(id)) {
        placeProject(project.id, { teamIds: [...teamIds, id], isOpenToEveryone })
      }
    }
  }

  function takeProject(id: string, projectId: string, opensTo: "admins" | "everyone") {
    const placed = projectsOf(id).find(({ project }) => project.id === projectId)
    needed.delete(keyOf(id, projectId))

    if (placed) {
      placeProject(projectId, {
        teamIds: placed.teamIds.filter((teamId) => teamId !== id),
        isOpenToEveryone: placed.isOpenToEveryone || (isOnlyIn(placed) && opensTo === "everyone")
      })
    }
  }

  return {
    list: () => teams,
    isMine,
    keepApprovers,
    setTeamsOf(personId, teamIds) {
      keepApprovers(personId, teamIds)

      teams = teams.map((team) => {
        const others = team.people.filter((id) => id !== personId)
        const isIn = team.people.includes(personId)

        if (isIn === teamIds.includes(team.id)) {
          return team
        }

        return { ...team, people: isIn ? others : [...others, personId] }
      })
    },
    actions: {
      listCompanyTeams: async () => ({
        company: readCompany(),
        canChange: true,
        teams: sortBy(teams, [(team) => !isMine(team)]).map((team) => {
          const projects = projectsOf(team.id)

          return {
            id: team.id,
            name: team.name,
            position: team.position,
            isMine: isMine(team),
            people: team.people.slice(0, MOST_FACES).map(findPerson),
            peopleCount: team.people.length,
            projectCount: projects.length,
            pictures: pickPictures(projects.map(({ project }) => project))
          }
        })
      }),
      async loadCompanyTeam(id) {
        const team = teams.find((candidate) => candidate.id === id)

        return team
          ? {
              id,
              name: team.name,
              company: readCompany(),
              position: team.position,
              isMine: isMine(team),
              people: team.people.map((personId) => ({
                person: findPerson(personId),
                role: roles.get(personId) ?? "reviewer"
              })),
              hasAllProjects: false,
              projects: projectsOf(id).map((placed) => ({
                ...describeChoice(placed.project),
                approval: needed.has(keyOf(id, placed.project.id)) ? "must" : "can",
                isOnlyHere: isOnlyIn(placed)
              })),
              canChange: true
            }
          : null
      },
      listCompanyProjects: async () => listProjects().map(({ project }) => describeChoice(project)),
      async createTeam({ name, personIds, projectIds }) {
        refuseTaken(name)
        refuseStrangers(personIds)
        madeCount += 1
        const id = `made-${madeCount}`
        const position = Math.max(...teams.map((team) => team.position), -1) + 1
        teams = [...teams, { id, name, position, people: personIds }]
        addProjects(id, projectIds)

        return { teamId: id }
      },
      async renameTeam(id, name) {
        refuseTaken(name, id)
        change(id, () => ({ name }))
      },
      async deleteTeam(id, opensTo) {
        for (const { project } of projectsOf(id)) {
          takeProject(id, project.id, opensTo)
        }

        teams = teams.filter((team) => team.id !== id)
      },
      async addTeamPeople(id, personIds) {
        refuseStrangers(personIds)

        change(id, ({ people }) => ({
          people: [...people, ...personIds.filter((personId) => !people.includes(personId))]
        }))
      },
      async removeTeamPerson(id, personId) {
        refuseLastApprover(id, personId)
        change(id, ({ people }) => ({ people: people.filter((candidate) => candidate !== personId) }))
      },
      addTeamProjects: async (id, projectIds) => addProjects(id, projectIds),
      async setTeamApproval(id, projectId, approval: TeamApproval) {
        if (approval === "must") {
          needed.add(keyOf(id, projectId))
        } else {
          needed.delete(keyOf(id, projectId))
        }
      },
      removeTeamProject: async (id, projectId) => takeProject(id, projectId, "admins")
    }
  }
}

function keyOf(teamId: string, projectId: string): string {
  return `${teamId} ${projectId}`
}

function describeChoice({ id, name, repository, folder, pictures }: ProjectSummary): ProjectChoice {
  return { id, name, repository, folder, picture: pictures[0] ?? null }
}

/** The clearest picture of each project comes before the second one of any. */
function pickPictures(projects: readonly ProjectSummary[]) {
  const ranked = sortBy(
    projects.flatMap(({ pictures }) => pictures.map((picture, rank) => ({ picture, rank }))),
    [({ rank }) => rank]
  )

  return uniqBy(
    ranked.map(({ picture }) => picture),
    ({ url }) => url
  ).slice(0, MOST_PICTURES)
}
