import { sortBy } from "es-toolkit"
import type { CompanyPerson, CompanyRole, NamedPlace } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"
import collaboration from "./collaboration.ts"
import type { DemoTeams } from "./demoTeams.ts"

export interface DemoCompanyPeopleOptions {
  /** The ID of the person who is looking. */
  me: string
  /** What people can do. Everyone who isn't in it reviews. */
  roles: Map<string, CompanyRole>
  teams: DemoTeams
  now: () => string
  readCompany: () => string
  listProjects: () => readonly NamedPlace[]
}

type Outsider = Pick<CompanyPerson, "email" | "expiresAt" | "id" | "name" | "role"> & {
  teamIds: readonly string[]
  /** Null for people who become members. */
  projectId: string | null
}

type DemoCompanyPeople = Pick<
  ReviewSource,
  "changeCompanyPerson" | "invitePeople" | "listCompanyPeople" | "removeCompanyPerson" | "sendInvitationAgain"
>

const DAY_MS = 24 * 60 * 60 * 1000
const DAYS_TO_ANSWER = 7

export const createDemoRoles = () =>
  new Map<string, CompanyRole>([
    ["ada", "admin"],
    ["mona", "admin"],
    ["erik", "viewer"]
  ])

/** Everyone in the company, its guests, and those who haven't answered yet. Changes stay until the page is loaded again. */
export function createDemoCompanyPeople(options: DemoCompanyPeopleOptions): DemoCompanyPeople {
  const { me, roles, teams, now, readCompany, listProjects } = options
  const inDays = (days: number) => new Date(Date.parse(now()) + days * DAY_MS).toISOString()

  let memberIds = collaboration.people.filter(({ canOpenProject }) => canOpenProject).map(({ id }) => id)
  let invitedCount = 0

  let outsiders: readonly Outsider[] = [
    {
      id: "sam",
      name: null,
      email: "sam@fabrikam.com",
      role: "reviewer",
      teamIds: [],
      projectId: "booking",
      expiresAt: inDays(5.75)
    },
    {
      id: "cecil",
      name: "Cecil Folk",
      email: "cecil@fabrikam.com",
      role: "reviewer",
      teamIds: [],
      projectId: "own",
      expiresAt: null
    }
  ]

  const isMember = (id: string) => memberIds.includes(id)

  function changeOutsider(id: string, change: Partial<Outsider>) {
    outsiders = outsiders.map((outsider) => (outsider.id === id ? { ...outsider, ...change } : outsider))
  }

  function listMembers(): CompanyPerson[] {
    return collaboration.people
      .filter(({ id }) => isMember(id))
      .map(({ id, name, email }) => ({
        id,
        name,
        email,
        role: roles.get(id) ?? "reviewer",
        teams: teams.list().filter(({ people }) => people.includes(id)),
        guestOf: null,
        expiresAt: null
      }))
  }

  const listOutsiders = (): CompanyPerson[] =>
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
    listCompanyPeople: async () => ({
      company: readCompany(),
      canChange: true,
      people: sortBy(
        [...listOutsiders(), ...listMembers()].map((person) => ({
          ...person,
          teams: person.teams.map(({ id, name }) => ({ id, name }))
        })),
        [({ expiresAt }) => expiresAt === null, ({ id }) => id !== me, ({ name, email }) => name ?? email]
      )
    }),
    async changeCompanyPerson(id, { role, teamIds, isGuest }) {
      if (!isMember(id)) {
        changeOutsider(id, {
          ...(role && { role }),
          ...(teamIds && { teamIds }),
          ...(isGuest === false && { projectId: null })
        })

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
    async removeCompanyPerson(id) {
      if (isMember(id)) {
        refuseLastAdmin(id)
        teams.setTeamsOf(id, [])
        roles.delete(id)
        memberIds = memberIds.filter((memberId) => memberId !== id)
      } else {
        outsiders = outsiders.filter((outsider) => outsider.id !== id)
      }
    },
    async invitePeople({ emails, ...choices }) {
      const added = emails.map((email): Outsider => {
        invitedCount += 1

        return { id: `invited-${invitedCount}`, name: null, email, expiresAt: inDays(DAYS_TO_ANSWER), ...choices }
      })

      outsiders = [...added, ...outsiders]
    },
    sendInvitationAgain: async (id) => changeOutsider(id, { expiresAt: inDays(DAYS_TO_ANSWER) })
  }
}
