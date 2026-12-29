import { imagesIn } from "@better-apps/refracto/adapters/objectStorage"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import type { OrganizationPerson, ProjectChoice } from "@better-apps/refracto/review/model"
import type { ReviewSource } from "@better-apps/refracto/review/source"

interface FakeTeam {
  id: string
  name: string
  hasAllProjects: boolean
  /** The projects that only this team can open. */
  projects: ProjectChoice[]
}

interface FakeOrganization {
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

  const source: ReviewSource = {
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
