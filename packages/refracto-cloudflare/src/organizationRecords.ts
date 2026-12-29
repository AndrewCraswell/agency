import type { OrganizationChange } from "@better-apps/refracto/review/model"
import {
  and,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  notExists,
  notInArray,
  or,
  sql,
  type SQL
} from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { alias, type AnySQLiteColumn } from "drizzle-orm/sqlite-core"
import { comment, commentThread, reaction } from "./database/comments.ts"
import {
  deletedProjects,
  guests,
  invitations,
  organizations,
  people,
  projects,
  projectStates,
  removedPeople,
  runReviewers,
  teamPeople,
  teamProjects,
  teams,
  type SavedState
} from "./database/schema.ts"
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

export type Project = Omit<typeof projects.$inferSelect, "checkedAt" | "createdAt"> & {
  /** The organization's ID at WorkOS, which knows who works there. */
  workosOrganizationId: string
  organizationName: string
}

/** Everything else stays as it is. */
export interface ProjectUpdate {
  name?: string
  isOpenToEveryone?: boolean
  /** Every team that has the project from now on. */
  teamIds?: readonly string[]
}

type NewProject = Omit<typeof projects.$inferInsert, "id" | "checkedAt" | "createdAt">

export interface Person {
  id: string
  email: string
}

type NewInvitation = Omit<typeof invitations.$inferSelect, "busyUntil">

/** Someone who was invited and hasn't joined yet. */
export type Invited = NewInvitation & {
  organizationName: string
  workosOrganizationId: string
  /** Of the one project that a guest is invited to. */
  projectName: string | null
}

export interface NewTeam {
  organizationId: string
  name: string
  hasAllProjects?: boolean
  people?: readonly string[]
  projects?: readonly string[]
}

/** Where a run waits for someone: its pull request, its branch, or only itself. */
export interface AwaitedPlace {
  projectId: string
  place: string
}

/** The Worker's own database: organizations, their projects and teams, and who was invited or removed. */
export type OrganizationRecords = ReturnType<typeof organizationRecords>

const LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789"
const ID_LENGTH = 20

/** How many people the list of projects shows of each team. */
const MOST_FACES = 3

/** Longer than one change at WorkOS takes. A claim only gets this old when a request ends without giving it back. */
const LONGEST_CLAIM_MS = 60_000

const claimable = { organization: organizations, invitation: invitations }

type ClaimOf = keyof typeof claimable

/** Can be part of a file's name and of a host's name, and nobody can guess it. */
export function createId(): string {
  const numbers = crypto.getRandomValues(new Uint32Array(ID_LENGTH))

  return Array.from(numbers, (number) => LETTERS[number % LETTERS.length]).join("")
}

/** A query can only have 100 values, so a list goes in as one. */
export const isOneOf = (column: AnySQLiteColumn, values: readonly string[]) =>
  sql`${column} in (select value from json_each(${JSON.stringify(values)}))`

const PROJECT = {
  id: projects.id,
  organizationId: projects.organizationId,
  workosOrganizationId: organizations.workosId,
  organizationName: organizations.name,
  name: projects.name,
  host: projects.host,
  repositoryId: projects.repositoryId,
  repository: projects.repository,
  folder: projects.folder,
  isOpenToEveryone: projects.isOpenToEveryone
}

const byName = (column: AnySQLiteColumn) => sql`${column} collate nocase`

/** By when the teams were made, so a new one doesn't move the others. */
const positionInOrganization = sql<number>`row_number() over (partition by ${teams.organizationId} order by ${teams.createdAt}, ${teams.id}) - 1`

const isTrue = (condition: SQL) => sql<boolean>`${condition}`.mapWith(Boolean)
const inSmallLetters = (email: string) => email.trim().toLowerCase()

export function organizationRecords(database: D1Database) {
  const orm = drizzle(database, { casing: "snake_case" })

  /** Whether an admin removed them from this organization. */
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

  /** Whether they haven't answered an invitation to this organization. It also counts after its last day. */
  const isInvitedTo = (organizationId: AnySQLiteColumn, { email }: Person) =>
    isTrue(
      exists(
        orm
          .select({ id: invitations.id })
          .from(invitations)
          .where(and(eq(invitations.organizationId, organizationId), eq(invitations.email, inSmallLetters(email))))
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
      isInvited: isInvitedTo(projects.organizationId, person),
      isOpenToEveryone: projects.isOpenToEveryone,
      isInAudience: isTrue(sql`${projects.isOpenToEveryone} or ${exists(team)}`),
      guestRole: guests.role
    }
  }

  /** One row for each of these teams that is of the project's own organization. */
  const sharesOf = (projectId: string, teamIds: readonly string[]) =>
    orm
      .select({ organizationId: teams.organizationId, teamId: teams.id, projectId: projects.id })
      .from(teams)
      .innerJoin(projects, eq(projects.organizationId, teams.organizationId))
      .where(and(eq(projects.id, projectId), isOneOf(teams.id, teamIds)))

  /** One row for each of these teams that is of this organization. */
  const placesIn = (organizationId: string, userId: string, teamIds: readonly string[]) =>
    orm
      .select({ teamId: teams.id, userId: sql`${userId}`.as("user_id") })
      .from(teams)
      .where(and(eq(teams.organizationId, organizationId), isOneOf(teams.id, teamIds)))

  const isTeam = (organizationId: string, teamId: string) =>
    and(eq(teams.organizationId, organizationId), eq(teams.id, teamId))

  /** One row for each of these people in one team. A team can have hundreds, so they are one value. */
  const newPlaces = (organizationId: string, teamId: string, userIds: readonly string[]) =>
    orm
      .select({ teamId: teams.id, userId: sql<string>`value`.as("user_id") })
      .from(teams)
      .innerJoin(sql`json_each(${JSON.stringify(userIds)})`, sql`true`)
      .where(isTeam(organizationId, teamId))

  /** One row for each of these projects in one team. */
  const newShares = (organizationId: string, teamId: string, projectIds: readonly string[]) =>
    orm
      .select({ organizationId: teams.organizationId, teamId: teams.id, projectId: projects.id })
      .from(teams)
      .innerJoin(projects, eq(projects.organizationId, teams.organizationId))
      .where(and(isTeam(organizationId, teamId), isOneOf(projects.id, projectIds)))

  const isGuestIn = (organizationId: string, userId: string) =>
    and(
      eq(guests.userId, userId),
      inArray(
        guests.projectId,
        orm.select({ id: projects.id }).from(projects).where(eq(projects.organizationId, organizationId))
      )
    )

  const teamsOf = (organizationId: string) =>
    orm.select({ id: teams.id }).from(teams).where(eq(teams.organizationId, organizationId))

  /** Keeps the name that someone has now, for the teams that they are in. */
  const nameOf = ({ id, name }: { id: string; name: string }) =>
    orm
      .insert(people)
      .values({ id, name })
      .onConflictDoUpdate({ target: people.id, set: { name }, setWhere: ne(people.name, name) })

  /** Returns null when someone took it back, and once the person has joined. */
  async function findInvitation(id: string): Promise<Invited | null> {
    const found = await orm
      .select({
        invitation: invitations,
        organizationName: organizations.name,
        workosOrganizationId: organizations.workosId,
        projectName: projects.name
      })
      .from(invitations)
      .innerJoin(organizations, eq(organizations.id, invitations.organizationId))
      .leftJoin(projects, eq(projects.id, invitations.projectId))
      .where(eq(invitations.id, id))
      .get()

    if (!found) {
      return null
    }

    const { invitation, ...names } = found
    const { busyUntil: _, ...invited } = invitation

    return { ...invited, ...names }
  }

  /** Whether no request works on something. */
  const isFree = (busyUntil: AnySQLiteColumn<{ data: Date }>) => or(isNull(busyUntil), lte(busyUntil, new Date()))

  async function setClaim(of: ClaimOf, id: string, condition: SQL | undefined): Promise<Date | null> {
    const table = claimable[of]
    const until = new Date(Date.now() + LONGEST_CLAIM_MS)

    const claimed = await orm
      .update(table)
      .set({ busyUntil: until })
      .where(and(eq(table.id, id), condition))
      .returning({ id: table.id })

    return claimed.length > 0 ? until : null
  }

  return {
    async addOrganization(organization: { id: string; workosId: string; name: string }) {
      await orm.insert(organizations).values(organization)
    },

    /**
     * Returns null when this folder of the repository already is a project, here or in another organization. Leaves out
     * teams that belong to another one.
     */
    async addProject(project: NewProject, teamIds: readonly string[] = []): Promise<string | null> {
      const id = createId()

      const [[added]] = await orm.batch([
        orm
          .insert(projects)
          .values({ ...project, id })
          .onConflictDoNothing({ target: [projects.host, projects.repositoryId, projects.folder] })
          .returning({ id: projects.id }),
        orm.insert(teamProjects).select(sharesOf(id, teamIds))
      ])

      return added?.id ?? null
    },

    /**
     * Reads the organizations with these IDs at WorkOS, and all of their teams. Leaves out those that removed this
     * person, and those whose invitation they haven't answered.
     */
    async findEmployers(person: Person, workosIds: readonly string[]) {
      const isEmployer = and(
        isOneOf(organizations.workosId, workosIds),
        sql`not ${isRemovedFrom(organizations.id, person)}`,
        sql`not ${isInvitedTo(organizations.id, person)}`
      )

      const [employers, itsTeams] = await orm.batch([
        orm
          .select({ id: organizations.id, workosId: organizations.workosId, name: organizations.name })
          .from(organizations)
          .where(isEmployer)
          .orderBy(byName(organizations.name), organizations.id),
        orm
          .select({
            organizationId: teams.organizationId,
            id: teams.id,
            name: teams.name,
            isMine: isTrue(sql`${teamPeople.userId} is not null`)
          })
          .from(teams)
          .innerJoin(organizations, eq(organizations.id, teams.organizationId))
          .leftJoin(teamPeople, and(eq(teamPeople.teamId, teams.id), eq(teamPeople.userId, person.id)))
          .where(isEmployer)
          .orderBy(byName(teams.name), teams.id)
      ])

      return employers.map((organization) => ({
        ...organization,
        teams: itsTeams.flatMap(({ organizationId, ...team }) => (organizationId === organization.id ? [team] : []))
      }))
    },

    async findProject(id: string): Promise<Project | null> {
      const found = await orm
        .select(PROJECT)
        .from(projects)
        .innerJoin(organizations, eq(organizations.id, projects.organizationId))
        .where(eq(projects.id, id))
        .get()

      return found ?? null
    },

    /** Every team of the organization, by name, and whether it can open this project. */
    async listAudience({ id, organizationId }: Pick<Project, "id" | "organizationId">, userId: string) {
      return orm
        .select({
          id: teams.id,
          name: teams.name,
          hasProject: isTrue(sql`${teams.hasAllProjects} or ${teamProjects.projectId} is not null`),
          isMine: isTrue(sql`${teamPeople.userId} is not null`)
        })
        .from(teams)
        .leftJoin(teamProjects, and(eq(teamProjects.teamId, teams.id), eq(teamProjects.projectId, id)))
        .leftJoin(teamPeople, and(eq(teamPeople.teamId, teams.id), eq(teamPeople.userId, userId)))
        .where(eq(teams.organizationId, organizationId))
        .orderBy(byName(teams.name), teams.id)
    },

    /** Leaves out teams that are gone or belong to another organization. A team with all projects keeps this one. */
    async updateProject(id: string, { name, isOpenToEveryone, teamIds }: ProjectUpdate) {
      // The ID stays the same. It is here because an update needs a value, even when only the teams change.
      const update = orm.update(projects).set({ id, name, isOpenToEveryone }).where(eq(projects.id, id))

      if (!teamIds) {
        await update

        return
      }

      await orm.batch([
        update,
        orm.delete(teamProjects).where(eq(teamProjects.projectId, id)),
        orm.insert(teamProjects).select(sharesOf(id, teamIds))
      ])
    },

    /** Also deletes how it is doing, its place in teams, its invitations, and its comments. Its files wait for `takeDeleted`. */
    async deleteProject(id: string) {
      const checkAt = new Date()

      const itsPlace = orm
        .select({
          id: projects.id,
          organizationId: projects.organizationId,
          checkAt: sql`${checkAt.getTime()}`.as("check_at")
        })
        .from(projects)
        .where(eq(projects.id, id))

      await orm.batch([
        orm
          .insert(deletedProjects)
          .select(itsPlace)
          .onConflictDoUpdate({ target: deletedProjects.id, set: { checkAt } }),
        orm.delete(projects).where(eq(projects.id, id)),
        // The messages, and who has read them, go along with their conversations.
        orm.delete(commentThread).where(eq(commentThread.orgId, id)),
        orm.delete(reaction).where(eq(reaction.orgId, id))
      ])
    },

    /**
     * Picks the deleted project whose files have waited the longest. Until `checkAt`, nobody else gets it. Returns null when
     * none is waiting. A project that someone added again with its old ID keeps its files.
     */
    async takeDeleted(checkAt: Date) {
      const waiting = orm
        .select({ id: deletedProjects.id })
        .from(deletedProjects)
        .where(
          and(
            lte(deletedProjects.checkAt, new Date()),
            notInArray(deletedProjects.id, orm.select({ id: projects.id }).from(projects))
          )
        )
        .orderBy(deletedProjects.checkAt)
        .limit(1)

      const [taken] = await orm
        .update(deletedProjects)
        .set({ checkAt })
        .where(inArray(deletedProjects.id, waiting))
        .returning({ id: deletedProjects.id, organizationId: deletedProjects.organizationId })

      return taken ?? null
    },

    async checkDeletedAgain(id: string, checkAt: Date) {
      await orm.update(deletedProjects).set({ checkAt }).where(eq(deletedProjects.id, id))
    },

    /**
     * Picks the projects whose runs nobody has checked since then, those that wait the longest first. Each one goes to only
     * one of the people who look at the same moment. `runs` is the fingerprint from the saved state.
     */
    async takeUnchecked(ids: readonly string[], { since, most }: { since: Date; most: number }) {
      const waiting = orm
        .select({ id: projects.id })
        .from(projects)
        .where(and(isOneOf(projects.id, ids), or(isNull(projects.checkedAt), lte(projects.checkedAt, since))))
        .orderBy(projects.checkedAt)
        .limit(most)

      const taken = await orm
        .update(projects)
        .set({ checkedAt: new Date() })
        .where(inArray(projects.id, waiting))
        .returning({ id: projects.id })

      const takenIds = taken.map(({ id }) => id)

      return orm
        .select({ project: PROJECT, runs: projectStates.runs })
        .from(projects)
        .innerJoin(organizations, eq(organizations.id, projects.organizationId))
        .leftJoin(projectStates, eq(projectStates.projectId, projects.id))
        .where(isOneOf(projects.id, takenIds))
    },

    /** Does nothing for a project that is gone. */
    async saveState(projectId: string, { runs, ...state }: SavedState) {
      const itsProject = orm
        .select({
          projectId: projects.id,
          state: sql`${JSON.stringify(state)}`.as("state"),
          runs: sql`${runs}`.as("runs")
        })
        .from(projects)
        .where(eq(projects.id, projectId))

      await orm
        .insert(projectStates)
        .select(itsProject)
        .onConflictDoUpdate({ target: projectStates.projectId, set: { state, runs } })
    },

    async findState(projectId: string): Promise<SavedState | null> {
      const found = await orm.select().from(projectStates).where(eq(projectStates.projectId, projectId)).get()

      return found ? { ...found.state, runs: found.runs } : null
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
     * Reads the organizations with these IDs at WorkOS, and the ones where this person is a guest. It also returns
     * projects that they can't open, with what decides their role there. Everything comes from one trip to the
     * database.
     */
    async findOrganizations(person: Person, workosIds: readonly string[]) {
      const guestProjects = orm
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
        .where(inArray(projects.id, guestProjects))

      // The first few people of each team, by name.
      const ranked = orm
        .select({
          teamId: teamPeople.teamId,
          id: people.id,
          name: people.name,
          place:
            sql<number>`row_number() over (partition by ${teamPeople.teamId} order by ${byName(people.name)}, ${people.id})`.as(
              "place"
            )
        })
        .from(teamPeople)
        .innerJoin(people, eq(people.id, teamPeople.userId))
        .innerJoin(teams, eq(teams.id, teamPeople.teamId))
        .where(inArray(teams.organizationId, employers))
        .as("ranked")

      const [itsOrganizations, itsProjects, itsTeams, shares, faces] = await orm.batch([
        orm
          .select({
            id: organizations.id,
            workosId: organizations.workosId,
            name: organizations.name,
            isRemoved: isRemovedFrom(organizations.id, person),
            isInvited: isInvitedTo(organizations.id, person)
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
            state: projectStates.state,
            ...grantsOf(person)
          })
          .from(projects)
          .leftJoin(guests, isInvitationOf(person))
          .leftJoin(projectStates, eq(projectStates.projectId, projects.id))
          .where(or(inArray(projects.organizationId, employers), inArray(projects.id, guestProjects)))
          .orderBy(byName(projects.name), projects.id),
        // Someone who can open every project doesn't work on all of them, so a team with all projects isn't here.
        orm
          .select({
            id: teams.id,
            organizationId: teams.organizationId,
            name: teams.name,
            position: positionInOrganization,
            isMine: isTrue(sql`${teamPeople.userId} is not null`)
          })
          .from(teams)
          .leftJoin(teamPeople, and(eq(teamPeople.teamId, teams.id), eq(teamPeople.userId, person.id)))
          .where(and(inArray(teams.organizationId, employers), eq(teams.hasAllProjects, false)))
          .orderBy(byName(teams.name)),
        orm
          .select({ teamId: teamProjects.teamId, projectId: teamProjects.projectId })
          .from(teamProjects)
          .where(inArray(teamProjects.organizationId, employers)),
        orm
          .select({ teamId: ranked.teamId, id: ranked.id, name: ranked.name })
          .from(ranked)
          .where(lte(ranked.place, MOST_FACES))
          .orderBy(sql`${ranked.place}`)
      ])

      return {
        organizations: itsOrganizations,
        projects: itsProjects,
        teams: itsTeams,
        teamProjects: shares,
        teamPeople: faces
      }
    },

    /** Returns null when it is gone. */
    async findOrganization(id: string) {
      const found = await orm
        .select({ name: organizations.name, newPeopleRole: organizations.newPeopleRole })
        .from(organizations)
        .where(eq(organizations.id, id))
        .get()

      return found ?? null
    },

    async updateOrganization(id: string, { name, newPeopleRole }: OrganizationChange) {
      await orm.update(organizations).set({ name, newPeopleRole }).where(eq(organizations.id, id))
    },

    /** Reads the organizations with these IDs at WorkOS, by name, and whether this person can join each by themselves. */
    async findDoors(person: Person, workosIds: readonly string[]) {
      const isGuest = isTrue(
        exists(
          orm
            .select({ id: guests.projectId })
            .from(guests)
            .innerJoin(projects, eq(projects.id, guests.projectId))
            .where(and(eq(projects.organizationId, organizations.id), eq(guests.email, inSmallLetters(person.email))))
        )
      )

      const found = await orm
        .select({
          id: organizations.id,
          workosId: organizations.workosId,
          name: organizations.name,
          newPeopleRole: organizations.newPeopleRole,
          isRemoved: isRemovedFrom(organizations.id, person),
          isInvited: isInvitedTo(organizations.id, person),
          isGuest
        })
        .from(organizations)
        .where(isOneOf(organizations.workosId, workosIds))
        .orderBy(byName(organizations.name), organizations.id)

      // An admin decided about all of these people, and joining would give them more than that.
      return found.map(({ isRemoved, isInvited, isGuest: isVisiting, ...organization }) => ({
        ...organization,
        isOpen: !isRemoved && !isInvited && !isVisiting
      }))
    },

    async addTeam({ organizationId, name, hasAllProjects, people: userIds = [], projects: chosen = [] }: NewTeam) {
      const teamId = createId()

      await orm.batch([
        orm.insert(teams).values({ id: teamId, organizationId, name, hasAllProjects }),
        orm.insert(teamPeople).select(newPlaces(organizationId, teamId, userIds)),
        orm.insert(teamProjects).select(newShares(organizationId, teamId, chosen))
      ])

      return teamId
    },

    async renameTeam(organizationId: string, teamId: string, name: string) {
      await orm.update(teams).set({ name }).where(isTeam(organizationId, teamId))
    },

    /**
     * Projects that only this team could open stay closed to everyone but admins, or open to everyone in the
     * organization.
     */
    async deleteTeam(organizationId: string, teamId: string, opensTo: "admins" | "everyone" = "admins") {
      const others = alias(teamProjects, "others")

      const itsProjects = orm
        .select({ id: teamProjects.projectId })
        .from(teamProjects)
        .where(eq(teamProjects.teamId, teamId))

      const otherTeams = orm
        .select({ id: others.teamId })
        .from(others)
        .where(and(eq(others.projectId, projects.id), ne(others.teamId, teamId)))

      const withAll = and(eq(teams.organizationId, organizationId), eq(teams.hasAllProjects, true))

      const itselfWithAll = orm
        .select({ id: teams.id })
        .from(teams)
        .where(and(withAll, eq(teams.id, teamId)))

      const teamsWithAll = orm
        .select({ id: teams.id })
        .from(teams)
        .where(and(withAll, ne(teams.id, teamId)))

      const isLeftAlone = and(
        eq(projects.organizationId, organizationId),
        or(inArray(projects.id, itsProjects), exists(itselfWithAll)),
        notExists(otherTeams),
        notExists(teamsWithAll)
      )

      const deletion = orm.delete(teams).where(isTeam(organizationId, teamId))

      await (opensTo === "everyone"
        ? orm.batch([orm.update(projects).set({ isOpenToEveryone: true }).where(isLeftAlone), deletion])
        : deletion)
    },

    /** Does nothing for a team of another organization, or for someone who is in it already. */
    async addTeamPeople(organizationId: string, teamId: string, userIds: readonly string[]) {
      await orm
        .insert(teamPeople)
        .select(newPlaces(organizationId, teamId, userIds))
        .onConflictDoNothing()
    },

    async removeTeamPerson(organizationId: string, teamId: string, userId: string) {
      const itsTeam = orm.select({ id: teams.id }).from(teams).where(isTeam(organizationId, teamId))
      await orm.delete(teamPeople).where(and(eq(teamPeople.userId, userId), inArray(teamPeople.teamId, itsTeam)))
    },

    /** Leaves out projects that are gone or belong to another organization. */
    async addTeamProjects(organizationId: string, teamId: string, projectIds: readonly string[]) {
      await orm
        .insert(teamProjects)
        .select(newShares(organizationId, teamId, projectIds))
        .onConflictDoNothing()
    },

    async removeTeamProject(organizationId: string, teamId: string, projectId: string) {
      const isShare = and(
        eq(teamProjects.organizationId, organizationId),
        eq(teamProjects.teamId, teamId),
        eq(teamProjects.projectId, projectId)
      )

      await orm.delete(teamProjects).where(isShare)
    },

    /** Every team of the organization by name, with everyone who is in it. */
    async listTeams(organizationId: string, userId: string) {
      const isOwn = eq(teams.organizationId, organizationId)

      const [itsTeams, places] = await orm.batch([
        orm
          .select({
            id: teams.id,
            name: teams.name,
            position: positionInOrganization,
            hasAllProjects: teams.hasAllProjects
          })
          .from(teams)
          .where(isOwn)
          .orderBy(byName(teams.name), teams.id),
        orm
          .select({ teamId: teamPeople.teamId, userId: teamPeople.userId })
          .from(teamPeople)
          .innerJoin(teams, eq(teams.id, teamPeople.teamId))
          .where(isOwn)
      ])

      const placesOf = Map.groupBy(places, ({ teamId }) => teamId)

      return itsTeams.map((team) => {
        const userIds = (placesOf.get(team.id) ?? []).map((place) => place.userId)

        return { ...team, userIds, isMine: userIds.includes(userId) }
      })
    },

    /** Someone who is invited to the same organization again only keeps the new invitation. */
    async saveInvitation({ id, organizationId, email, ...choices }: NewInvitation) {
      const { role, projectId, teamIds, invitedBy, expiresAt } = choices
      const set = { id, role, projectId, teamIds, invitedBy, expiresAt, busyUntil: null }

      await orm
        .insert(invitations)
        .values({ ...set, organizationId, email: inSmallLetters(email) })
        .onConflictDoUpdate({ target: [invitations.organizationId, invitations.email], set })
    },

    findInvitation,

    async listInvitations(organizationId: string) {
      return orm
        .select()
        .from(invitations)
        .where(eq(invitations.organizationId, organizationId))
        .orderBy(invitations.email)
    },

    /**
     * Returns false when it is gone, or while another request has it. It never brings one back, because that would keep someone
     * out who has joined.
     */
    async changeInvitation(
      id: string,
      { role, projectId, teamIds }: Partial<Pick<NewInvitation, "projectId" | "role" | "teamIds">>
    ): Promise<boolean> {
      const changed = await orm
        .update(invitations)
        .set({ role, projectId, teamIds })
        .where(and(eq(invitations.id, id), isFree(invitations.busyUntil)))
        .returning({ id: invitations.id })

      return changed.length > 0
    },

    async prolongInvitation(id: string, expiresAt: Date) {
      await orm.update(invitations).set({ expiresAt }).where(eq(invitations.id, id))
    },

    async deleteInvitation(id: string) {
      await orm.delete(invitations).where(eq(invitations.id, id))
    },

    /**
     * Keeps every other request away from what depends on the rest of an organization, or from an invitation. Returns
     * null when it is gone, or while another request has it. What it returns belongs to this claim alone, and is needed
     * to renew it or to end it.
     */
    async claim(of: ClaimOf, id: string): Promise<Date | null> {
      const { busyUntil } = claimable[of]

      return setClaim(of, id, isFree(busyUntil))
    },

    /** Returns null when another request has taken over, because the time was up. */
    async renewClaim(of: ClaimOf, id: string, until: Date): Promise<Date | null> {
      return setClaim(of, id, eq(claimable[of].busyUntil, until))
    },

    async endClaim(of: ClaimOf, id: string, until: Date) {
      const table = claimable[of]
      await orm
        .update(table)
        .set({ busyUntil: null })
        .where(and(eq(table.id, id), eq(table.busyUntil, until)))
    },

    /**
     * Puts someone into the teams that are still there, or makes them a guest of the one project. They can come back after an
     * admin removed them.
     */
    async acceptInvitation(
      { id, organizationId, teamIds }: Pick<NewInvitation, "id" | "organizationId" | "teamIds">,
      person: Person & { name: string }
    ) {
      const itsProject = orm
        .select({
          projectId: sql<string>`${invitations.projectId}`.as("project_id"),
          email: invitations.email,
          role: sql<"reviewer" | "viewer">`${invitations.role}`.as("role"),
          userId: sql<string>`${person.id}`.as("user_id"),
          createdAt: sql<Date>`${Date.now()}`.as("created_at")
        })
        .from(invitations)
        .where(and(eq(invitations.id, id), isNotNull(invitations.projectId)))

      await orm.batch([
        orm
          .delete(removedPeople)
          .where(
            and(
              eq(removedPeople.organizationId, organizationId),
              or(eq(removedPeople.userId, person.id), eq(removedPeople.email, inSmallLetters(person.email)))
            )
          ),
        orm
          .insert(guests)
          .select(itsProject)
          .onConflictDoUpdate({
            target: [guests.projectId, guests.email],
            set: { role: sql`excluded.role`, userId: person.id }
          }),
        orm
          .insert(teamPeople)
          .select(placesIn(organizationId, person.id, teamIds))
          .onConflictDoNothing(),
        nameOf(person),
        orm.delete(invitations).where(eq(invitations.id, id))
      ])
    },

    /** The guests of all projects of an organization, by name. */
    async listGuests(organizationId: string) {
      return orm
        .select({
          id: people.id,
          name: people.name,
          email: guests.email,
          role: guests.role,
          projectId: guests.projectId,
          joinedAt: guests.createdAt
        })
        .from(guests)
        .innerJoin(projects, eq(projects.id, guests.projectId))
        .innerJoin(people, eq(people.id, guests.userId))
        .where(eq(projects.organizationId, organizationId))
        .orderBy(byName(people.name), guests.email)
    },

    async changeGuest(organizationId: string, userId: string, role: "reviewer" | "viewer") {
      await orm.update(guests).set({ role }).where(isGuestIn(organizationId, userId))
    },

    /** For someone who can open more than the one project from now on. */
    async deleteGuest(organizationId: string, userId: string) {
      await orm.delete(guests).where(isGuestIn(organizationId, userId))
    },

    async inviteGuest(projectId: string, email: string, role: "reviewer" | "viewer") {
      await orm
        .insert(guests)
        .values({ projectId, email: inSmallLetters(email), role })
        .onConflictDoUpdate({ target: [guests.projectId, guests.email], set: { role } })
    },

    /** Keeps the name that they have now. */
    async savePerson(person: { id: string; name: string }) {
      await nameOf(person)
    },

    /** The same for several people at once. */
    async savePeople(everyone: readonly { id: string; name: string }[]) {
      const listed = orm
        .select({ id: sql<string>`value ->> 'id'`.as("id"), name: sql<string>`value ->> 'name'`.as("name") })
        .from(sql`json_each(${JSON.stringify(everyone.map(({ id, name }) => ({ id, name })))})`)
        .where(sql`true`)

      await orm
        .insert(people)
        .select(listed)
        .onConflictDoUpdate({ target: people.id, set: { name: sql`excluded.name` } })
    },

    /**
     * Puts someone into these teams of the organization, and takes them out of its other ones. Leaves out teams that
     * are gone.
     */
    async changeTeamsOf(organizationId: string, person: { id: string; name: string }, teamIds: readonly string[]) {
      await orm.batch([
        orm
          .delete(teamPeople)
          .where(and(eq(teamPeople.userId, person.id), inArray(teamPeople.teamId, teamsOf(organizationId)))),
        orm.insert(teamPeople).select(placesIn(organizationId, person.id, teamIds)),
        nameOf(person)
      ])
    },

    /** Which of these addresses belong to people whom the organization removed. They come back as they were asked. */
    async findRemoved(organizationId: string, emails: readonly string[]): Promise<ReadonlySet<string>> {
      const removed = await orm
        .select({ email: removedPeople.email })
        .from(removedPeople)
        .where(
          and(
            eq(removedPeople.organizationId, organizationId),
            isOneOf(removedPeople.email, emails.map(inSmallLetters))
          )
        )

      const known = new Set(removed.map(({ email }) => email))

      return new Set(emails.filter((email) => known.has(inSmallLetters(email))))
    },

    /** Finds the runs of this organization that wait for someone. */
    listAwaited: (organizationId: string, userId: string): Promise<AwaitedPlace[]> =>
      orm
        .select({ projectId: runReviewers.projectId, place: runReviewers.place })
        .from(runReviewers)
        .innerJoin(projects, eq(projects.id, runReviewers.projectId))
        .where(
          and(
            eq(projects.organizationId, organizationId),
            eq(runReviewers.userId, userId),
            eq(runReviewers.isOptional, false)
          )
        ),

    /** Takes away everything that they were given in this organization, and keeps them out of it. */
    async removePerson(organizationId: string, person: Person) {
      const email = inSmallLetters(person.email)

      const itsProjects = orm
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.organizationId, organizationId))

      await orm.batch([
        orm
          .insert(removedPeople)
          .values({ organizationId, userId: person.id, email })
          .onConflictDoUpdate({ target: [removedPeople.organizationId, removedPeople.userId], set: { email } }),
        orm
          .delete(teamPeople)
          .where(and(eq(teamPeople.userId, person.id), inArray(teamPeople.teamId, teamsOf(organizationId)))),
        orm.delete(guests).where(and(eq(guests.email, email), inArray(guests.projectId, itsProjects))),
        // A run would otherwise wait for them forever.
        orm
          .delete(runReviewers)
          .where(and(eq(runReviewers.userId, person.id), inArray(runReviewers.projectId, itsProjects))),
        // Only teams, the lists of guests, comments, and reviewers show names. Someone can still be one of those in another
        // organization, and what they wrote or asked keeps their name.
        orm.delete(people).where(
          and(
            eq(people.id, person.id),
            notInArray(people.id, orm.select({ id: teamPeople.userId }).from(teamPeople)),
            notExists(
              orm
                .select({ id: comment.id })
                .from(comment)
                .where(and(eq(comment.authorType, "user"), eq(comment.authorId, person.id)))
            ),
            notExists(orm.select({ id: guests.userId }).from(guests).where(eq(guests.userId, person.id))),
            notExists(
              orm
                .select({ id: runReviewers.userId })
                .from(runReviewers)
                .where(or(eq(runReviewers.userId, person.id), eq(runReviewers.askedBy, person.id)))
            )
          )
        )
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
