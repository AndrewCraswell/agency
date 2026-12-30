import { omit, pick, range, sortBy } from "es-toolkit"
import { choosePictures, describeOwnProject } from "../src/review/local/describeOwnProject.ts"
import type {
  OrganizationProjects,
  ComponentSummary,
  ProjectSummary,
  RunOutcome,
  RunSummary,
  TeamDetails
} from "../src/review/model.ts"
import { describeTeam, sortProjects, type Team, type TeamOptions } from "../src/review/projects.ts"
import type { Searchable } from "../src/review/source.ts"
import data from "./data.ts"
import { findPerson } from "./demoPeople.ts"
import { crowdTeamIds, OWN_TEAM, type DemoTeam, type DemoTeams, type PlacedProject } from "./demoTeams.ts"

const HOUR_MS = 60 * 60 * 1000

/** How much more a crowded organization has: projects in the first team, spread over fewer repositories. */
const CROWD_PROJECT_COUNT = 116
const CROWD_REPOSITORY_COUNT = 36

export interface DemoProjectOutline {
  id: string
  name: string
  repository: string
  folder?: string
  teamIds: readonly string[]
  isOpenToEveryone?: boolean
  /** The components on its pictures, the top one first. A project without a run has none. */
  components?: readonly [string, string, string]
  storyCount?: number
  newestRun?: { outcome: RunOutcome; hoursAgo: number }
  waitingCount?: number
}

export interface DemoProjects {
  list: (text: string) => readonly OrganizationProjects[]
  loadTeam: (id: string) => TeamDetails | null
  /** Every project, with who can open it. */
  placed: readonly PlacedProject[]
  /** Everything that a search can find. */
  search: () => Pick<Searchable, "projects" | "teams">
}

export interface DemoProjectsOptions {
  name: string
  /** The organization's name. */
  organization: string
  /** The folder of the demo's own project, and who can open it. */
  folder: string
  teamIds: readonly string[]
  isOpenToEveryone: boolean
  teams: DemoTeams
  /** Who can open the other projects, once someone changed that. */
  places: ReadonlyMap<string, Pick<PlacedProject, "isOpenToEveryone" | "teamIds">>
  storyCount: number
  runs: readonly RunSummary[]
  components: readonly ComponentSummary[]
  isCrowded: boolean
  /** What someone created in the demo. */
  created: readonly DemoProjectOutline[]
  /** The IDs of what someone deleted in the demo. */
  deleted: ReadonlySet<string>
}

export const OWN_REPOSITORY = "contoso/web-ui"
const NO_TEAM: Team = { id: "none", name: null, position: 0, isMine: false, people: [] }

const OUTLINES: readonly DemoProjectOutline[] = [
  {
    id: "forms",
    name: "Contoso forms",
    repository: "contoso/web-ui",
    folder: "packages/forms",
    teamIds: [OWN_TEAM],
    components: ["checkbox-checked", "field-default", "radio-default"],
    storyCount: 142,
    newestRun: { outcome: "review", hoursAgo: 1 },
    waitingCount: 1
  },
  {
    id: "navigation",
    name: "Contoso navigation",
    repository: "contoso/navigation",
    teamIds: [OWN_TEAM],
    components: ["tabs-vertical", "nav-default", "breadcrumb-default"],
    storyCount: 64,
    newestRun: { outcome: "rejected", hoursAgo: 3 }
  },
  {
    id: "charts",
    name: "Contoso charts",
    repository: "contoso/web-ui",
    folder: "packages/charts",
    teamIds: [OWN_TEAM, "internal-tools"],
    components: ["carousel-default", "progressbar-default", "list-default"],
    storyCount: 57,
    newestRun: { outcome: "unchanged", hoursAgo: 25 }
  },
  {
    id: "icons",
    name: "Contoso icons",
    repository: "contoso/icons",
    teamIds: [OWN_TEAM],
    components: ["switch-checked", "breadcrumb-default", "button-primary"],
    storyCount: 210,
    newestRun: { outcome: "approved", hoursAgo: 27 }
  },
  {
    id: "booking",
    name: "Contoso Air booking",
    repository: "contoso/air",
    folder: "apps/booking",
    teamIds: ["booking"],
    components: ["card-elevated", "dropdown-open", "searchbox-default"],
    storyCount: 96,
    newestRun: { outcome: "review", hoursAgo: 2 },
    waitingCount: 2
  },
  {
    id: "checkin",
    name: "Contoso Air check-in",
    repository: "contoso/air",
    folder: "apps/check-in",
    teamIds: ["booking"]
  },
  {
    id: "seats",
    name: "Contoso Air seats",
    repository: "contoso/air",
    folder: "apps/seats",
    teamIds: ["booking"],
    components: ["slider-default", "dropdown-open", "switch-checked"],
    storyCount: 31,
    newestRun: { outcome: "unchanged", hoursAgo: 26 }
  },
  {
    id: "checkout",
    name: "Contoso checkout",
    repository: "contoso/checkout",
    teamIds: ["payments"],
    components: ["dialog-default", "field-default", "button-primary"],
    storyCount: 74,
    newestRun: { outcome: "review", hoursAgo: 2 },
    waitingCount: 1
  },
  {
    id: "invoices",
    name: "Contoso invoices",
    repository: "contoso/invoices",
    teamIds: ["payments"],
    components: ["menu-context", "table-default", "badge-danger"],
    storyCount: 52,
    newestRun: { outcome: "approved", hoursAgo: 28 }
  },
  {
    id: "admin",
    name: "Contoso admin",
    repository: "contoso/admin",
    folder: "apps/web",
    teamIds: ["internal-tools"],
    components: ["table-default", "nav-default", "radio-default"],
    storyCount: 120,
    newestRun: { outcome: "rejected", hoursAgo: 2 }
  },
  {
    id: "miles",
    name: "Contoso miles",
    repository: "contoso/miles",
    teamIds: ["loyalty"],
    components: ["card-elevated", "avatargroup-stacked", "rating-default"],
    storyCount: 39,
    newestRun: { outcome: "approved", hoursAgo: 29 }
  },
  {
    id: "storefront",
    name: "Contoso storefront",
    repository: "contoso/storefront",
    teamIds: ["storefront"],
    components: ["field-default", "dropdown-open", "badge-danger"],
    storyCount: 163,
    newestRun: { outcome: "review", hoursAgo: 27 },
    waitingCount: 1
  },
  {
    id: "emails",
    name: "Contoso email kit",
    repository: "contoso/email-kit",
    teamIds: ["storefront"],
    components: ["toast-success", "accordion-open", "avatargroup-stacked"],
    storyCount: 26,
    newestRun: { outcome: "approved", hoursAgo: 90 }
  },
  {
    id: "brand",
    name: "Contoso brand site",
    repository: "contoso/brand",
    teamIds: [],
    components: ["persona-default", "card-elevated", "link-default"],
    storyCount: 22,
    newestRun: { outcome: "unchanged", hoursAgo: 30 }
  }
]

/** The demo's own project, and others that only have a card, in an organization with teams. */
export function createDemoProjects(options: DemoProjectsOptions): DemoProjects {
  const {
    isCrowded,
    created,
    deleted,
    folder,
    teamIds: ownTeamIds,
    isOpenToEveryone,
    teams: demoTeams,
    organization,
    places
  } = options

  const pictures = choosePictures()
  options.components.forEach(pictures.add)
  const own = { ...pick(options, ["name", "runs", "storyCount"]), pictures: pictures.finish() }
  const outlines = [...created, ...OUTLINES, ...(isCrowded ? createCrowd() : [])]

  const projects = [
    {
      teamIds: ownTeamIds,
      isOpenToEveryone,
      project: { ...describeOwnProject(own), repository: OWN_REPOSITORY, folder: folder || null }
    },
    ...outlines.map((outline) => ({
      teamIds: outline.teamIds,
      isOpenToEveryone: outline.isOpenToEveryone ?? false,
      ...places.get(outline.id),
      project: describeOutline(outline, options.components)
    }))
  ].filter(({ project }) => !deleted.has(project.id))

  const teams = demoTeams.list().map((team: DemoTeam) => ({
    ...team,
    isMine: demoTeams.isMine(team),
    people: team.people.map(findPerson).map(({ id, name }) => ({ id, name }))
  }))

  const describe = (team: Team, options: TeamOptions) => {
    const own = projects.filter(({ teamIds }) => (team === NO_TEAM ? teamIds.length === 0 : teamIds.includes(team.id)))

    return describeTeam(
      team,
      own.map(({ project }) => project),
      options
    )
  }

  const ownFirst = sortBy(teams, [({ isMine }) => !isMine])

  return {
    search: () => ({
      projects: sortProjects(projects.map(({ project }) => project)).map((project) => {
        const { teamIds = [] } = projects.find((candidate) => candidate.project === project) ?? {}

        return {
          project,
          teams: teams.flatMap((team) => (teamIds.includes(team.id) ? [pick(team, ["id", "name", "position"])] : [])),
          organization: null
        }
      }),
      teams: ownFirst.map((team) => ({ ...omit(describe(team, { showsAll: true }), ["projects"]), organization: null }))
    }),
    placed: projects,
    list: (text) => [
      {
        id: "contoso",
        name: organization,
        canCreate: true,
        teams: [...ownFirst, NO_TEAM].map((team) => describe(team, { text })),
        projects: []
      }
    ],
    loadTeam(id) {
      const team = [...teams, NO_TEAM].find((candidate) => candidate.id === id)

      return team ? { ...describe(team, { showsAll: true }), canCreate: true } : null
    }
  }
}

function createCrowd(): DemoProjectOutline[] {
  const finished = OUTLINES.filter(({ newestRun }) => newestRun)
  // What needs a review comes first, so without this step those projects would all look the same.
  const looksOf = (index: number) => finished[(index + Math.floor(index / finished.length)) % finished.length]!

  return [
    ...range(CROWD_PROJECT_COUNT).map((index) => ({
      ...finished[index % finished.length]!,
      components: looksOf(index).components!,
      storyCount: looksOf(index).storyCount! + index,
      id: `service-${index}`,
      name: `Contoso service ${index + 1}`,
      repository: `contoso/service-${(index % CROWD_REPOSITORY_COUNT) + 1}`,
      teamIds: [OWN_TEAM]
    })),
    ...crowdTeamIds.map((teamId, index) => ({
      ...finished[index % finished.length]!,
      id: `app-${index}`,
      name: `Contoso app ${index + 1}`,
      repository: `contoso/app-${index + 1}`,
      teamIds: [teamId]
    }))
  ]
}

function describeOutline(outline: DemoProjectOutline, components: readonly ComponentSummary[]): ProjectSummary {
  const { id, name, repository, folder = null, storyCount = null, newestRun, waitingCount = 0 } = outline
  const startedAt = new Date(Date.parse(data.now) - (newestRun?.hoursAgo ?? 0) * HOUR_MS).toISOString()

  return {
    id,
    name,
    repository,
    folder: folder || null,
    pictures: (outline.components ?? []).flatMap(
      (componentId) => components.find((component) => component.id === componentId)?.picture ?? []
    ),
    storyCount,
    newestRun: newestRun ? { outcome: newestRun.outcome, startedAt } : null,
    waiting: waitingCount > 0 ? { count: waitingCount, startedAt } : null,
    isOpen: false,
    isSettingUp: !newestRun
  }
}
