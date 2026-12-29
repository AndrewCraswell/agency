import type { PeopleGroupDetails, PeopleSearch, Person, SomeoneDetails } from "@better-apps/refracto/review/model"
import type { ReviewSource } from "@better-apps/refracto/review/source"
import { createMemory } from "./memory.ts"
import { organizationMembers, type OrganizationMembersOptions } from "./organizationMembers.ts"
import type { OrganizationRecords, Project } from "./organizationRecords.ts"
import type { Reviewer } from "./signIn.ts"

/** Someone types a name letter by letter, and each letter asks for these people again. */
const PEOPLE_LIFE_MS = 60_000

/** How many people a list shows. */
const MOST_PEOPLE = 20

/** How many people the card of a team shows. */
const MOST_FACES = 5

type OwnProject = Pick<Project, "id" | "isOpenToEveryone" | "organizationId" | "workosOrganizationId">

interface Known extends Person {
  isGuest: boolean
  canOpenProject: boolean
}

interface Team {
  id: string
  name: string
  userIds: ReadonlySet<string>
}

interface Everyone {
  people: readonly Known[]
  /** Only the teams that can open the project. The name of another one could tell about a project that is a secret. */
  teams: readonly Team[]
}

export interface ProjectPeopleOptions extends OrganizationMembersOptions {
  records: OrganizationMembersOptions["records"] &
    Pick<OrganizationRecords, "listAudience" | "listGuests" | "listTeams">
}

export type ProjectPeople = Pick<ReviewSource, "findPeople" | "loadGroup" | "loadPerson">

export type OpenPeople = (project: OwnProject, reviewer: Reviewer, me: Person) => ProjectPeople

/** Someone who has never said their name goes by their address, so the name hides it as well. */
const hideAddress = (person: Known): Known => ({
  ...person,
  name: person.name === person.email ? person.name.split("@", 1)[0]! : person.name,
  email: null
})

/**
 * Finds people for a mention: everyone in the organization, and the project's guests. A guest only finds who can open the
 * project, and nobody's address. Searching for an address doesn't tell them that someone has it.
 */
export function projectPeople({ workos, records }: ProjectPeopleOptions): OpenPeople {
  const { readEveryone } = organizationMembers({ workos, records })
  const recent = createMemory<Everyone>({ lifeMs: PEOPLE_LIFE_MS, most: 50 })

  async function read(project: OwnProject): Promise<Everyone> {
    const [{ members }, everyTeam, audience, guests] = await Promise.all([
      readEveryone({ organization: project }),
      records.listTeams(project.organizationId, ""),
      records.listAudience(project, ""),
      records.listGuests(project.organizationId)
    ])

    const allowed = new Set(audience.flatMap(({ id, hasProject }) => (hasProject ? [id] : [])))
    const memberIds = new Set(members.map(({ id }) => id))

    const teams = everyTeam.flatMap(({ id, name, userIds }) =>
      allowed.has(id) ? [{ id, name, userIds: new Set(userIds.filter((userId) => memberIds.has(userId))) }] : []
    )

    const isInTeam = (userId: string) => teams.some(({ userIds }) => userIds.has(userId))

    const people = [
      ...members.map(({ id, name, email, role }) => ({
        id,
        name,
        email,
        isGuest: false,
        canOpenProject: role === "admin" || project.isOpenToEveryone || isInTeam(id)
      })),
      ...guests
        .filter(({ projectId }) => projectId === project.id)
        .map(({ id, name, email }) => ({ id, name, email, isGuest: true, canOpenProject: true }))
    ]

    return { people: people.toSorted((one, other) => one.name.localeCompare(other.name, "en")), teams }
  }

  const readRecent = async (project: OwnProject) =>
    recent.read(project.id) ?? recent.keep(project.id, await read(project))

  return (project, reviewer, me) => {
    async function readVisible(): Promise<Everyone> {
      const everyone = await readRecent(project)

      if (everyone.people.some(({ id, isGuest }) => id === reviewer.id && !isGuest)) {
        return everyone
      }

      // Guests, and people who come through the repository.
      return {
        people: everyone.people
          .filter(({ canOpenProject }) => canOpenProject)
          .map((person) => (person.id === reviewer.id ? person : hideAddress(person))),
        teams: []
      }
    }

    const describe = ({ id, name, email, canOpenProject }: Known): SomeoneDetails => ({
      ...(id === reviewer.id ? me : { id, name, email }),
      job: null,
      group: null,
      owns: null,
      components: [],
      canOpenProject
    })

    const describeTeam = ({ id, name, userIds }: Team) => ({ id, name, memberCount: userIds.size })

    return {
      async findPeople(text): Promise<PeopleSearch> {
        const { people, teams } = await readVisible()
        const wanted = text.trim().toLowerCase()
        const fits = ({ name }: { name: string }) => ` ${name.toLowerCase()}`.includes(` ${wanted}`)
        // Only with an "@", so that letters don't find people whose name says something else.
        const isAddress = wanted.includes("@")

        const found = people.filter(
          (person) => fits(person) || (isAddress && person.email?.toLowerCase().startsWith(wanted))
        )

        return {
          people: found.slice(0, MOST_PEOPLE).map(describe),
          // Nobody would hear about a mention of a team without people.
          groups: teams.filter((team) => team.userIds.size > 0 && fits(team)).map(describeTeam),
          count: found.length
        }
      },
      async loadPerson(id) {
        const { people } = await readVisible()
        const person = people.find((candidate) => candidate.id === (id === me.id ? reviewer.id : id))

        return person ? describe(person) : null
      },
      async loadGroup(id): Promise<PeopleGroupDetails | null> {
        const { people, teams } = await readVisible()
        const team = teams.find((candidate) => candidate.id === id)

        return team
          ? {
              ...describeTeam(team),
              members: people
                .filter((person) => team.userIds.has(person.id))
                .slice(0, MOST_FACES)
                .map(describe)
                .map(({ id: personId, name, email }) => ({ id: personId, name, email }))
            }
          : null
      }
    }
  }
}
