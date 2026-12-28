import { pick, sortBy } from "es-toolkit"
import type { OrganizationPerson, OrganizationRole, NamedPlace } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { findPerson, listPeople } from "./demoPeople.ts"
import type { DemoTeams } from "./demoTeams.ts"

export interface DemoOrganizationPeopleOptions {
  /** The ID of the person who is looking. */
  me: string
  /** What people can do. Everyone who isn't in it reviews. */
  roles: Map<string, OrganizationRole>
  /** Everyone who isn't a guest or invited. */
  members: Set<string>
  teams: DemoTeams
  now: () => string
  readOrganization: () => string
  listProjects: () => readonly NamedPlace[]
}

type Outsider = Pick<OrganizationPerson, "email" | "expiresAt" | "id" | "joinedAt" | "name" | "role"> & {
  teamIds: readonly string[]
  /** Null for people who become members. */
  projectId: string | null
}

type DemoOrganizationPeople = Pick<
  ReviewSource,
  | "changeOrganizationPerson"
  | "invitePeople"
  | "listOrganizationPeople"
  | "removeOrganizationPerson"
  | "sendInvitationAgain"
>

const DAY_MS = 24 * 60 * 60 * 1000
const DAYS_TO_ANSWER = 7

export const createDemoRoles = () =>
  new Map<string, OrganizationRole>([
    ["ada", "admin"],
    ["mona", "admin"],
    ["erik", "viewer"]
  ])

/**
 * Everyone in the organization, its guests, and those who haven't answered yet. Changes stay until the page is loaded
 * again.
 */
export function createDemoOrganizationPeople(options: DemoOrganizationPeopleOptions): DemoOrganizationPeople {
  const { me, roles, members, teams, now, readOrganization, listProjects } = options
  const inDays = (days: number) => new Date(Date.parse(now()) + days * DAY_MS).toISOString()

  let invitedCount = 0

  let outsiders: readonly Outsider[] = [
    {
      id: "sam",
      name: null,
      email: "sam@fabrikam.com",
      role: "reviewer",
      teamIds: [],
      projectId: "booking",
      joinedAt: null,
      expiresAt: inDays(5.75)
    },
    {
      ...pick(findPerson("cecil"), ["id", "name", "email"]),
      role: "reviewer",
      teamIds: [],
      projectId: "own",
      joinedAt: inDays(-1),
      expiresAt: null
    }
  ]

  /** Someone who accepted their invitation counts as a member from now on. The others do once they accept. */
  function makeMember(id: string) {
    const guest = outsiders.find((outsider) => outsider.id === id)

    if (guest?.name) {
      members.add(id)
      roles.set(id, guest.role)
      outsiders = outsiders.filter((outsider) => outsider !== guest)
    } else {
      changeOutsider(id, { projectId: null })
    }
  }

  function changeOutsider(id: string, change: Partial<Outsider>) {
    outsiders = outsiders.map((outsider) => (outsider.id === id ? { ...outsider, ...change } : outsider))
  }

  function listMembers(): OrganizationPerson[] {
    return listPeople(members).map(({ id, name, email }) => ({
      id,
      name,
      email,
      role: roles.get(id) ?? "reviewer",
      teams: teams.list().filter(({ people }) => people.includes(id)),
      guestOf: null,
      joinedAt: null,
      expiresAt: null
    }))
  }

  const listOutsiders = (): OrganizationPerson[] =>
    outsiders.map(({ teamIds, projectId, ...outsider }) => ({
      ...outsider,
      teams: teams.list().filter(({ id }) => teamIds.includes(id)),
      guestOf: listProjects().find(({ id }) => id === projectId) ?? null
    }))

  function refuseLastAdmin(id: string) {
    if (roles.get(id) === "admin" && [...roles.values()].filter((role) => role === "admin").length === 1) {
      throw new Error("Make someone else an admin first.")
    }
  }

  return {
    listOrganizationPeople: async () => ({
      organization: readOrganization(),
      canChange: true,
      people: sortBy(
        [...listOutsiders(), ...listMembers()].map((person) => ({
          ...person,
          teams: person.teams.map(({ id, name }) => ({ id, name }))
        })),
        [({ expiresAt }) => expiresAt === null, ({ id }) => id !== me, ({ name, email }) => name ?? email]
      )
    }),
    async changeOrganizationPerson(id, { role, teamIds, isGuest }) {
      if (isGuest === false) {
        makeMember(id)
      }

      if (!members.has(id)) {
        changeOutsider(id, { ...(role && { role }), ...(teamIds && { teamIds }) })

        return
      }

      if (role && role !== "admin") {
        refuseLastAdmin(id)
      }

      if (role === "viewer") {
        teams.keepApprovers(id, [])
      }

      if (teamIds) {
        teams.setTeamsOf(id, teamIds)
      }

      if (role) {
        roles.set(id, role)
      }
    },
    async removeOrganizationPerson(id) {
      if (members.has(id)) {
        refuseLastAdmin(id)
        teams.setTeamsOf(id, [])
        roles.delete(id)
        members.delete(id)
      } else {
        outsiders = outsiders.filter((outsider) => outsider.id !== id)
      }
    },
    async invitePeople({ emails, ...choices }) {
      const added = emails.map((email): Outsider => {
        invitedCount += 1

        return {
          id: `invited-${invitedCount}`,
          name: null,
          email,
          joinedAt: null,
          expiresAt: inDays(DAYS_TO_ANSWER),
          ...choices
        }
      })

      outsiders = [...added, ...outsiders]
    },
    sendInvitationAgain: async (id) => changeOutsider(id, { expiresAt: inDays(DAYS_TO_ANSWER) })
  }
}
