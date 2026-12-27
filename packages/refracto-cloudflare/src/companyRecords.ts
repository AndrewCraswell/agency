import { and, eq, exists, inArray, or, sql, type SQL } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"
import { guests, organizations, projects, removedPeople, teamPeople, teamProjects, teams } from "./database/schema.ts"
import type { ProjectGrants } from "./role.ts"

export type SqlValue = string | number | null

export interface D1Statement {
  bind(...values: readonly SqlValue[]): D1Statement
  run(): Promise<{ results: readonly object[] }>
  all(): Promise<{ results: readonly object[] }>
  raw(): Promise<readonly object[]>
}

/** The parts of Cloudflare's own type for a database that Refracto uses. */
export interface D1Database {
  prepare(query: string): D1Statement
  /** Does all of it, or nothing. */
  batch(statements: readonly D1Statement[]): Promise<readonly { results: readonly object[] }[]>
}

export type Project = Omit<typeof projects.$inferSelect, "createdAt"> & {
  /** The company's ID at WorkOS, which knows who works there. */
  workosOrganizationId: string
}

type NewProject = Omit<typeof projects.$inferInsert, "id" | "createdAt">

export interface Person {
  id: string
  email: string
}

interface NewTeam {
  organizationId: string
  name: string
  hasAllProjects?: boolean
  people?: readonly string[]
  projects?: readonly string[]
}

/** The Worker's own database: companies, their projects and teams, and who was invited or removed. */
export type CompanyRecords = ReturnType<typeof companyRecords>

const LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789"
const ID_LENGTH = 20

/** Can be part of a file's name and of a host's name, and nobody can guess it. */
export function createId(): string {
  const numbers = crypto.getRandomValues(new Uint32Array(ID_LENGTH))

  return Array.from(numbers, (number) => LETTERS[number % LETTERS.length]).join("")
}

/** A query can only have 100 values, so a list goes in as one. */
const isOneOf = (column: AnySQLiteColumn, values: readonly string[]) =>
  sql`${column} in (select value from json_each(${JSON.stringify(values)}))`

const byName = (column: AnySQLiteColumn) => sql`${column} collate nocase`
const isTrue = (condition: SQL) => sql<boolean>`${condition}`.mapWith(Boolean)
const inSmallLetters = (email: string) => email.trim().toLowerCase()

export function companyRecords(database: D1Database) {
  const orm = drizzle(database, { casing: "snake_case" })

  /** Whether an admin removed them from this company. */
  const isRemovedFrom = (organizationId: AnySQLiteColumn, { id, email }: Person) =>
    isTrue(
      exists(
        orm
          .select({ id: removedPeople.userId })
          .from(removedPeople)
          .where(
            and(
              eq(removedPeople.organizationId, organizationId),
              or(eq(removedPeople.userId, id), eq(removedPeople.email, inSmallLetters(email)))
            )
          )
      )
    )

  const isInvitationOf = ({ email }: Person) =>
    and(eq(guests.projectId, projects.id), eq(guests.email, inSmallLetters(email)))

  /** What decides someone's role in each project of a query, which has to join their invitations. */
  function grantsOf(person: Person) {
    const team = orm
      .select({ id: teams.id })
      .from(teamPeople)
      .innerJoin(teams, eq(teams.id, teamPeople.teamId))
      .leftJoin(teamProjects, and(eq(teamProjects.teamId, teams.id), eq(teamProjects.projectId, projects.id)))
      .where(
        and(
          eq(teamPeople.userId, person.id),
          eq(teams.organizationId, projects.organizationId),
          or(eq(teams.hasAllProjects, true), eq(teamProjects.projectId, projects.id))
        )
      )

    return {
      isRemoved: isRemovedFrom(projects.organizationId, person),
      isOpenToEveryone: projects.isOpenToEveryone,
      isInAudience: isTrue(sql`${projects.isOpenToEveryone} or ${exists(team)}`),
      guestRole: guests.role
    }
  }

  return {
    async addOrganization(organization: { id: string; workosId: string; name: string }) {
      await orm.insert(organizations).values(organization)
    },

    /** Returns null when this folder of the repository already is a project, here or in another company. */
    async addProject(project: NewProject): Promise<string | null> {
      const [added] = await orm
        .insert(projects)
        .values({ ...project, id: createId() })
        .onConflictDoNothing({ target: [projects.host, projects.repositoryId, projects.folder] })
        .returning({ id: projects.id })

      return added?.id ?? null
    },

    async findProject(id: string): Promise<Project | null> {
      const found = await orm
        .select({
          id: projects.id,
          organizationId: projects.organizationId,
          workosOrganizationId: organizations.workosId,
          name: projects.name,
          host: projects.host,
          repositoryId: projects.repositoryId,
          repository: projects.repository,
          folder: projects.folder,
          isOpenToEveryone: projects.isOpenToEveryone
        })
        .from(projects)
        .innerJoin(organizations, eq(organizations.id, projects.organizationId))
        .where(eq(projects.id, id))
        .get()

      return found ?? null
    },

    /** Returns null when there is no such project any more. */
    async findGrants(projectId: string, person: Person): Promise<ProjectGrants | null> {
      const found = await orm
        .select(grantsOf(person))
        .from(projects)
        .leftJoin(guests, isInvitationOf(person))
        .where(eq(projects.id, projectId))
        .get()

      return found ?? null
    },

    /**
     * Reads the companies with these IDs at WorkOS, and the ones where this person is a guest. It also returns projects that
     * they can't open, with what decides their role there. Everything comes from one trip to the database.
     */
    async findCompanies(person: Person, workosIds: readonly string[]) {
      const invitations = orm
        .select({ id: guests.projectId })
        .from(guests)
        .where(eq(guests.email, inSmallLetters(person.email)))

      const employers = orm
        .select({ id: organizations.id })
        .from(organizations)
        .where(isOneOf(organizations.workosId, workosIds))

      const inviting = orm
        .select({ id: projects.organizationId })
        .from(projects)
        .where(inArray(projects.id, invitations))

      const [companies, itsProjects, itsTeams] = await orm.batch([
        orm
          .select({
            id: organizations.id,
            workosId: organizations.workosId,
            name: organizations.name,
            isRemoved: isRemovedFrom(organizations.id, person)
          })
          .from(organizations)
          .where(or(inArray(organizations.id, employers), inArray(organizations.id, inviting)))
          .orderBy(byName(organizations.name), organizations.id),
        orm
          .select({
            id: projects.id,
            organizationId: projects.organizationId,
            name: projects.name,
            host: projects.host,
            repositoryId: projects.repositoryId,
            repository: projects.repository,
            folder: projects.folder,
            ...grantsOf(person)
          })
          .from(projects)
          .leftJoin(guests, isInvitationOf(person))
          .where(or(inArray(projects.organizationId, employers), inArray(projects.id, invitations)))
          .orderBy(byName(projects.name), projects.id),
        // One line for each project of a team. Someone who can open every project doesn't work on all of them.
        orm
          .select({
            projectId: teamProjects.projectId,
            id: teams.id,
            name: teams.name,
            isMine: isTrue(sql`${teamPeople.userId} is not null`)
          })
          .from(teamProjects)
          .innerJoin(teams, eq(teams.id, teamProjects.teamId))
          .leftJoin(teamPeople, and(eq(teamPeople.teamId, teams.id), eq(teamPeople.userId, person.id)))
          .where(and(inArray(teamProjects.organizationId, employers), eq(teams.hasAllProjects, false)))
          .orderBy(byName(teams.name))
      ])

      return { companies, projects: itsProjects, teams: itsTeams }
    },

    async addTeam({ organizationId, name, hasAllProjects, people = [], projects: chosen = [] }: NewTeam) {
      const teamId = createId()

      await orm.batch([
        orm.insert(teams).values({ id: teamId, organizationId, name, hasAllProjects }),
        ...people.map((userId) => orm.insert(teamPeople).values({ teamId, userId })),
        ...chosen.map((projectId) => orm.insert(teamProjects).values({ organizationId, teamId, projectId }))
      ])

      return teamId
    },

    async deleteTeam(organizationId: string, teamId: string) {
      await orm.delete(teams).where(and(eq(teams.organizationId, organizationId), eq(teams.id, teamId)))
    },

    async inviteGuest(projectId: string, email: string, role: "reviewer" | "viewer") {
      await orm
        .insert(guests)
        .values({ projectId, email: inSmallLetters(email), role })
        .onConflictDoUpdate({ target: [guests.projectId, guests.email], set: { role } })
    },

    /** Takes away everything that they were given in this company, and keeps them out of it. */
    async removePerson(organizationId: string, person: Person) {
      const email = inSmallLetters(person.email)
      const theirTeams = orm.select({ id: teams.id }).from(teams).where(eq(teams.organizationId, organizationId))

      const itsProjects = orm
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.organizationId, organizationId))

      await orm.batch([
        orm
          .insert(removedPeople)
          .values({ organizationId, userId: person.id, email })
          .onConflictDoUpdate({ target: [removedPeople.organizationId, removedPeople.userId], set: { email } }),
        orm.delete(teamPeople).where(and(eq(teamPeople.userId, person.id), inArray(teamPeople.teamId, theirTeams))),
        orm.delete(guests).where(and(eq(guests.email, email), inArray(guests.projectId, itsProjects)))
      ])
    },

    /** For when an admin invites them again. */
    async readmitPerson(organizationId: string, email: string) {
      await orm
        .delete(removedPeople)
        .where(and(eq(removedPeople.organizationId, organizationId), eq(removedPeople.email, inSmallLetters(email))))
    }
  }
}
