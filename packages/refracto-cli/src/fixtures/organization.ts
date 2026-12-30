import { imagesIn } from "@better-apps/refracto/adapters/objectStorage"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import type {
  FirstRun,
  NewOrganizationOptions,
  OrganizationDetails,
  OrganizationDomain,
  OrganizationPerson,
  ProjectChoice,
  ProjectSummary,
  SetupPullRequest
} from "@better-apps/refracto/review/model"
import type { StreamedSource } from "@better-apps/refracto/review/streamedSource"

interface FakeTeam {
  id: string
  name: string
  hasAllProjects: boolean
  /** The projects that only this team can open. */
  projects: ProjectChoice[]
}

interface FakeProject extends ProjectSummary {
  teamIds: readonly string[]
  isOpenToEveryone: boolean
}

interface FakeOrganization {
  details: OrganizationDetails
  /** What someone can join. */
  options: NewOrganizationOptions
  joined: string[]
  projects: FakeProject[]
  /** What happens in the project "Shop" next. Null once it has pictures. */
  step: FirstRun["step"]
  setup: SetupPullRequest
  /** Where the workflow of the last pull request takes pictures. */
  captureOn: string | null
  storybooks: { folder: string; name: string; projectId: string | null }[]
  teams: FakeTeam[]
  people: OrganizationPerson[]
  /** Who got an email, in order. */
  emails: string[]
  /** What someone chose for the projects of a deleted team. */
  opensTo: string | null
}

const shop: ProjectChoice = {
  id: "shop",
  name: "Shop",
  repository: "contoso/shop",
  folder: "packages/web",
  picture: null
}

const createProject = (project: Partial<FakeProject> & Pick<FakeProject, "id" | "name">): FakeProject => ({
  repository: "contoso/shop",
  folder: null,
  pictures: [],
  storyCount: null,
  newestRun: null,
  waiting: null,
  isOpen: false,
  teamIds: [],
  isOpenToEveryone: false,
  ...project
})

const createDomain = (name: string, domain: Partial<OrganizationDomain> = {}): OrganizationDomain => ({
  name,
  state: "waiting",
  checkedAt: null,
  record: { name: `_refracto.${name}`, value: "refracto-verification=k3v9x2m7" },
  isShared: false,
  ...domain
})

const createPerson = (person: Partial<OrganizationPerson> & Pick<OrganizationPerson, "id">): OrganizationPerson => ({
  name: null,
  email: null,
  role: "reviewer",
  teams: [],
  guestOf: null,
  joinedAt: null,
  expiresAt: null,
  ...person
})

/** An organization in memory, behind the addresses and the checks of the real server. */
export function createOrganization() {
  const design = { id: "team-1", name: "Design" }

  const state: FakeOrganization = {
    details: {
      id: "contoso",
      name: "Contoso",
      domains: [
        { name: "contoso.com", state: "verified", checkedAt: null, record: null, isShared: false },
        createDomain("fabrikam.com", { state: "notFound", checkedAt: "2026-03-02T10:00:00Z" })
      ],
      newPeopleRole: "reviewer",
      canChange: true
    },
    options: { invitation: null, organizations: [{ id: "fabrikam", name: "Fabrikam", peopleCount: 4 }] },
    joined: [],
    projects: [
      createProject({
        id: "shop",
        name: "Shop",
        folder: "packages/web",
        storyCount: 312,
        newestRun: { outcome: "review", startedAt: "2026-03-02T10:00:00Z" },
        waiting: { count: 2, startedAt: "2026-03-02T10:00:00Z" },
        teamIds: ["team-1", "team-2"]
      }),
      createProject({
        id: "icons",
        name: "Icons",
        repository: "contoso/icons",
        isSettingUp: true,
        teamIds: ["team-2"]
      }),
      createProject({ id: "docs", name: "Docs", repository: "contoso/docs", isOpenToEveryone: true })
    ],
    step: null,
    setup: {
      kind: "opened",
      pullRequest: { title: "Set up Refracto", number: 12, url: "https://github.com/contoso/shop/pull/12" }
    },
    captureOn: null,
    storybooks: [
      { folder: "packages/web", name: "web", projectId: null },
      { folder: "packages/mail", name: "mail", projectId: null }
    ],
    teams: [
      { ...design, hasAllProjects: false, projects: [shop] },
      { id: "team-2", name: "Web platform", hasAllProjects: true, projects: [] }
    ],
    people: [
      createPerson({
        id: "invitation-1",
        email: "sam@contoso.com",
        teams: [design],
        expiresAt: "2026-03-07T12:00:00Z"
      }),
      createPerson({ id: "alex", name: "Alex Kim", email: "alex@contoso.com", role: "admin", teams: [design] }),
      createPerson({ id: "lydia", name: "Lydia Bauer", email: "lydia@contoso.com" }),
      createPerson({ id: "mona", name: "Mona Kane", email: "mona@contoso.com" }),
      createPerson({ id: "mona-2", name: "Mona Kane", email: "kane@contoso.com" }),
      createPerson({ id: "kim", name: "Kim Lee", email: "kim@fabrikam.com", guestOf: { id: "shop", name: "Shop" } })
    ],
    emails: [],
    opensTo: null
  }

  const change = (id: string, next: Partial<OrganizationPerson>) => {
    state.people = state.people.map((person) => (person.id === id ? { ...person, ...next } : person))
  }

  const teamsOf = (ids: readonly string[]) =>
    state.teams.filter(({ id }) => ids.includes(id)).map(({ id, name }) => ({ id, name }))

  const peopleIn = (teamId: string) => state.people.filter(({ teams }) => teams.some(({ id }) => id === teamId))

  const describeProjects = (team: { id: string; name: string | null }, projects: readonly FakeProject[]) => ({
    ...team,
    position: 0,
    isMine: team.id === "team-1",
    people: [],
    repositoryCount: projects.length,
    projectCount: projects.length,
    projects
  })

  const inTeam = (id: string) => state.projects.filter(({ teamIds }) => teamIds.includes(id))

  const source: StreamedSource = {
    ...createLocalSource({
      project: "shop",
      projectDir: ".",
      configFile: null,
      blobs: imagesIn(memoryObjects()),
      records: memoryRecords(),
      readCheckout: async () => ({ branch: "main", commit: "abc" }),
      me: null,
      findStorybook: async () => ({ state: "missing" })
    }),
    loadOrganization: async () => state.details,
    updateOrganization: async (next) => {
      state.details = { ...state.details, ...next }
    },
    addDomain: async (name) => {
      const domain = createDomain(name)
      state.details = { ...state.details, domains: [...state.details.domains, domain] }

      return domain
    },
    checkDomain: async (name) =>
      name === "contoso.com" ? createDomain(name, { state: "verified", record: null }) : createDomain(name),
    removeDomain: async (name) => {
      state.details = { ...state.details, domains: state.details.domains.filter((domain) => domain.name !== name) }
    },
    loadNewOrganizationOptions: async (token) =>
      token === null ? { ...state.options, invitation: null } : state.options,
    createOrganization: async (name) => {
      state.joined.push(name)

      return { organizationId: "created" }
    },
    joinOrganization: async (id) => void state.joined.push(id),
    acceptInvitation: async (token) => void state.joined.push(token),
    listProjects: async () => [
      {
        id: "contoso",
        name: "Contoso",
        canCreate: true,
        projects: [],
        teams: [
          // The real one also has only the first few of each team.
          ...state.teams.map((team) => {
            const all = describeProjects({ id: team.id, name: team.name }, inTeam(team.id))

            return { ...all, projects: all.projects.slice(0, 1) }
          }),
          describeProjects(
            { id: "contoso-none", name: null },
            state.projects.filter(({ teamIds }) => teamIds.length === 0)
          )
        ]
      }
    ],
    loadTeamProjects: async (id) => {
      const team = state.teams.find((other) => other.id === id)

      return team ? { ...describeProjects({ id, name: team.name }, inTeam(id)), canCreate: true } : null
    },
    loadNewProjectOptions: async () => ({
      organizations: [
        {
          id: "contoso",
          name: "Contoso",
          canCreate: true,
          teams: state.teams.map(({ id, name }) => ({ id, name, isMine: true }))
        },
        { id: "fabrikam", name: "Fabrikam", canCreate: false, teams: [] }
      ],
      isConnected: true,
      accounts: [],
      addAccountUrl: "https://github.com/apps/refracto"
    }),
    findStorybooks: async () =>
      state.storybooks.map(({ folder, name, projectId }) => ({
        folder,
        name,
        storyFiles: 4,
        project: state.projects.find(({ id }) => id === projectId) ?? null
      })),
    createProject: async ({ name, repository, folder, teamIds, isOpenToEveryone }) => {
      state.projects.push(createProject({ id: "created", name, repository, folder, teamIds, isOpenToEveryone }))

      return { projectId: "created" }
    },
    loadProjectDetails: async () => {
      const [project] = state.projects

      return {
        id: "shop",
        name: project?.name ?? "",
        repository: "contoso/shop",
        isPrivate: true,
        folder: "packages/web",
        organization: { name: "Contoso", teams: state.teams.map(({ id, name }) => ({ id, name, isMine: true })) },
        teamIds: project?.teamIds ?? [],
        isOpenToEveryone: project?.isOpenToEveryone ?? false,
        canChange: true
      }
    },
    updateProject: async ({ name, teamIds, isOpenToEveryone }) => {
      state.projects = state.projects.map((project) =>
        project.id === "shop"
          ? {
              ...project,
              name: name ?? project.name,
              teamIds: teamIds ?? project.teamIds,
              isOpenToEveryone: isOpenToEveryone ?? project.isOpenToEveryone
            }
          : project
      )
    },
    loadFirstRun: async () => ({
      step: state.step,
      runId: null,
      pullRequest: null,
      buildSeconds: null,
      componentCount: null,
      progress: null,
      storybookUrl: null,
      problem: null
    }),
    openSetupPullRequest: async (_id, { captureOn }) => {
      state.captureOn = captureOn

      return state.setup
    },
    loadProjectUsage: async () => ({ pushes: 420, storyFiles: 96, isPublic: false }),
    deleteProject: async (id) => {
      state.projects = state.projects.filter((project) => project.id !== id)
    },
    listOrganizationTeams: async () => ({
      organization: "Contoso",
      canChange: true,
      teams: state.teams.map(({ id, name, hasAllProjects, projects }, position) => ({
        id,
        name,
        position,
        isMine: id === "team-1",
        people: [],
        peopleCount: peopleIn(id).filter(({ expiresAt }) => expiresAt === null).length,
        projectCount: hasAllProjects ? null : projects.length,
        pictures: []
      }))
    }),
    loadOrganizationTeam: async (id) => {
      const position = state.teams.findIndex((team) => team.id === id)
      const team = state.teams[position]

      return team
        ? {
            id,
            name: team.name,
            organization: "Contoso",
            position,
            isMine: id === "team-1",
            people: peopleIn(id).flatMap(({ id: personId, name, email, role }) =>
              name === null ? [] : [{ person: { id: personId, name, email }, role }]
            ),
            hasAllProjects: team.hasAllProjects,
            projects: team.projects.map((project) => ({ ...project, approval: "can", isOnlyHere: true })),
            canChange: true
          }
        : null
    },
    createTeam: async ({ name }) => {
      const teamId = `team-${state.teams.length + 1}`
      state.teams.push({ id: teamId, name, hasAllProjects: false, projects: [] })

      return { teamId }
    },
    renameTeam: async (id, name) => {
      state.teams = state.teams.map((team) => (team.id === id ? { ...team, name } : team))
    },
    deleteTeam: async (id, opensTo) => {
      state.teams = state.teams.filter((team) => team.id !== id)
      state.opensTo = opensTo
    },
    addTeamPeople: async (id, personIds) => {
      for (const { id: personId, teams } of state.people.filter((person) => personIds.includes(person.id))) {
        change(personId, { teams: [...teams, ...teamsOf([id])] })
      }
    },
    removeTeamPerson: async (id, personId) => {
      const person = state.people.find((other) => other.id === personId)
      change(personId, { teams: person?.teams.filter((team) => team.id !== id) ?? [] })
    },
    listOrganizationPeople: async () => ({ organization: "Contoso", people: state.people, canChange: true }),
    invitePeople: async ({ emails, role, teamIds, projectId }) => {
      for (const email of emails) {
        state.emails.push(email)

        state.people.push(
          createPerson({
            id: `invitation-${email}`,
            email,
            role,
            teams: teamsOf(teamIds),
            guestOf: projectId === null ? null : { id: projectId, name: "Shop" },
            expiresAt: "2026-03-09T12:00:00Z"
          })
        )
      }
    },
    sendInvitationAgain: async (id) => {
      state.emails.push(state.people.find((person) => person.id === id)?.email ?? "")
    },
    changeOrganizationPerson: async (id, { role, teamIds, isGuest }) => {
      const person = state.people.find((other) => other.id === id)

      if (person) {
        change(id, {
          role: role ?? person.role,
          teams: teamIds ? teamsOf(teamIds) : person.teams,
          guestOf: isGuest === false ? null : person.guestOf
        })
      }
    },
    removeOrganizationPerson: async (id) => {
      state.people = state.people.filter((person) => person.id !== id)
    }
  }

  return { source, state }
}
