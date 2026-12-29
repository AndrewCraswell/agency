import type { PeopleGroupDetails, PeopleSearch, Person, SomeoneDetails } from "@better-apps/refracto/review/model"
import type { ReviewSource } from "@better-apps/refracto/review/source"
import { createMemory } from "./memory.ts"
import { organizationMembers, type OrganizationMembersOptions } from "./organizationMembers.ts"
import type { OrganizationRecords, Project } from "./organizationRecords.ts"
import { shownName } from "./personName.ts"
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
  canReview: boolean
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

export interface ProjectPeople extends Pick<ReviewSource, "findPeople" | "loadGroup" | "loadPerson"> {
  /** Finds someone who can open the project, by their account, and says whether they can review it. */
  findReviewer(this: void, id: string): Promise<Pick<Known, "canReview" | "name"> | null>
  /**
   * Finds the accounts of everyone who can open the project, by the IDs of people and of teams. An address works too, for the
   * author of a review's note.
   */
  findRecipients(this: void, ids: readonly string[]): Promise<readonly string[]>
}

export type OpenPeople = (project: OwnProject, reviewer: Reviewer, me: Person) => ProjectPeople

/**
 * Finds people for a mention or a review: everyone in the organization, and the project's guests. A guest only finds who can open the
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
        name: shownName(name),
        email,
        isGuest: false,
        canOpenProject: role === "admin" || project.isOpenToEveryone || isInTeam(id),
        canReview: role !== "viewer"
      })),
      ...guests
        .filter(({ projectId }) => projectId === project.id)
        .map(({ id, name, email, role }) => ({
          id,
          name: shownName(name),
          email,
          isGuest: true,
          canOpenProject: true,
          canReview: role !== "viewer"
        }))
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
          .map((person) => (person.id === reviewer.id ? person : { ...person, email: null })),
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
      async findReviewer(id) {
        const find = async () => {
          const { people } = await readVisible()

          return people.find((person) => person.id === id && person.canOpenProject) ?? null
        }

        const known = await find()

        if (known?.canReview) {
          return known
        }

        // They can have got their role since.
        recent.forget(project.id)

        return find()
      },
      async findRecipients(ids) {
        if (ids.length === 0) {
          return []
        }

        const { people, teams } = await readRecent(project)
        const wanted = new Set([...ids, ...teams.flatMap((team) => (ids.includes(team.id) ? [...team.userIds] : []))])

        return people.flatMap(({ id, email, canOpenProject }) =>
          canOpenProject && (wanted.has(id) || (email !== null && wanted.has(email))) ? [id] : []
        )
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
