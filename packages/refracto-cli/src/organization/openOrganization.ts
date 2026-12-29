import { findClosestNames } from "@better-apps/refracto/closestNames"
import { CommandError, type ErrorCode } from "@better-apps/refracto/commandError"
import { z } from "zod"
import { NEW_PEOPLE_ROLES, ROLES, type Role } from "../commands/sharedArguments.ts"
import { askProject, openDashboard, type DashboardProject, type ProjectQuestion } from "../project/openDashboard.ts"
import type { KeyStore } from "../signIn/keyStore.ts"

const roleSchema = z.enum(ROLES)
const placeSchema = z.object({ id: z.string(), name: z.string() })

const teamsSchema = z.object({
  organization: z.string(),
  teams: z.array(
    placeSchema.extend({
      isMine: z.boolean(),
      peopleCount: z.number(),
      /** Null when it has every project, also those that come later. */
      projectCount: z.number().nullable()
    })
  )
})

const teamSchema = placeSchema.extend({
  organization: z.string(),
  isMine: z.boolean(),
  people: z.array(z.object({ person: placeSchema.extend({ email: z.string().nullable() }), role: roleSchema })),
  hasAllProjects: z.boolean(),
  projects: z.array(
    placeSchema.extend({ repository: z.string().nullable(), folder: z.string().nullable(), isOnlyHere: z.boolean() })
  ),
  canChange: z.boolean()
})

const peopleSchema = z.object({
  organization: z.string(),
  people: z.array(
    z.object({
      id: z.string(),
      /** Null until they accept their invitation. */
      name: z.string().nullable(),
      email: z.string().nullable(),
      role: roleSchema,
      teams: z.array(placeSchema),
      /** The only project that a guest can open. */
      guestOf: placeSchema.nullable(),
      joinedAt: z.string().nullable(),
      /** When their invitation ends. */
      expiresAt: z.string().nullable()
    })
  ),
  canChange: z.boolean()
})

const domainSchema = z.object({
  /** Such as `contoso.com`. */
  name: z.string(),
  state: z.enum(["verified", "waiting", "notFound"]),
  checkedAt: z.string().nullable(),
  /** What shows who the domain belongs to. Null once it is verified. */
  record: z.object({ name: z.string(), value: z.string() }).nullable(),
  /** Whether another organization has it, too. */
  isShared: z.boolean()
})

const organizationSchema = placeSchema.extend({
  domains: z.array(domainSchema),
  newPeopleRole: z.enum(NEW_PEOPLE_ROLES),
  canChange: z.boolean()
})

export type OrganizationDetails = z.infer<typeof organizationSchema>

export type Domain = z.infer<typeof domainSchema>

export type Team = z.infer<typeof teamsSchema>["teams"][number]

export type TeamDetails = z.infer<typeof teamSchema>

export type OrganizationPeople = z.infer<typeof peopleSchema>

export type Person = OrganizationPeople["people"][number]

/** The organization of a project, and the way to ask about it. */
export interface Organization {
  project: DashboardProject["project"]
  readDetails(this: void): Promise<OrganizationDetails>
  listTeams(this: void): Promise<z.infer<typeof teamsSchema>>
  readTeam(this: void, id: string): Promise<TeamDetails>
  listPeople(this: void): Promise<OrganizationPeople>
  /** The same, but returns null for someone who isn't in the organization, such as a guest. */
  tryListPeople(this: void): Promise<OrganizationPeople | null>
  /** Finds who this person can see in the project. That also works for guests. */
  findPeople(this: void, text: string): Promise<VisiblePeople>
  /** Changes something. Fails when it is gone. */
  change(this: void, path: string, question: ProjectQuestion): Promise<void>
  /** Adds a domain, or looks for its record again. */
  changeDomain(this: void, path: string, question: ProjectQuestion): Promise<Domain>
}

/** Guests aren't in the organization, so they only find who can open the project. */
const visibleSchema = z.object({
  people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string().nullable() })),
  groups: z.array(z.object({ id: z.string(), name: z.string(), memberCount: z.number() })),
  count: z.number()
})

export type VisiblePeople = z.infer<typeof visibleSchema>

/** Opens the organization that has the project of this folder, or the one with this name or ID. */
export async function openOrganization(project: string | undefined, keys: KeyStore): Promise<Organization> {
  const dashboard = await openDashboard(project, keys)

  async function ask(path: string, question?: ProjectQuestion): Promise<Response> {
    const response = await dashboard.ask(path, question)

    if (!response) {
      throw new CommandError(
        `This isn't there anymore, or you aren't in the organization of ${dashboard.project.name}.`,
        { code: "notAllowed" }
      )
    }

    return response
  }

  return {
    project: dashboard.project,
    readDetails: async () => dashboard.read(await ask("organization"), organizationSchema),
    listTeams: async () => dashboard.read(await ask("teams"), teamsSchema),
    readTeam: async (id) => dashboard.read(await ask(`teams/${encodeURIComponent(id)}`), teamSchema),
    listPeople: async () => dashboard.read(await ask("organization/people"), peopleSchema),
    async tryListPeople() {
      const response = await dashboard.ask("organization/people")

      return response && dashboard.read(response, peopleSchema)
    },
    findPeople: (text) => askProject(dashboard, `people?text=${encodeURIComponent(text)}`, visibleSchema),
    change: async (path, question) => void (await ask(path, question)),
    changeDomain: async (path, question) => dashboard.read(await ask(path, question), domainSchema)
  }
}

/** Two teams never have the same name. Capital letters make no difference. */
export function findTeam<Found extends Pick<Team, "id" | "name">>(teams: readonly Found[], name: string): Found {
  const wanted = name.toLowerCase()
  const team = teams.find(({ id }) => id === name) ?? teams.find((other) => other.name.toLowerCase() === wanted)

  if (!team) {
    throw notFound(
      `There is no team called ${name}, or you can't see it.`,
      name,
      teams.map((other) => other.name),
      { code: "teamNotFound", next: "refracto teams" }
    )
  }

  return team
}

/** Finds teams by their names, with commas in between. */
export const findTeams = <Found extends Pick<Team, "id" | "name">>(teams: readonly Found[], names: string): Found[] =>
  names
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => findTeam(teams, name))

/** Finds someone by their email address, name, or ID. Someone who was invited has no name yet. */
export function findPerson(people: readonly Person[], name: string): Person {
  const wanted = name.toLowerCase()

  const matches = people.filter((person) =>
    [person.id, person.email, person.name].some((known) => known?.toLowerCase() === wanted)
  )

  const [person] = matches

  if (matches.length > 1) {
    const list = matches.map(({ id, email }) => `${id}  ${email ?? ""}`.trimEnd()).join("\n")

    throw new CommandError(`Several people are called ${name}. Use the email address or ID of one:\n${list}`, {
      code: "personNotFound"
    })
  }

  if (!person) {
    throw notFound(
      `${name} isn't in the organization.`,
      name,
      people.flatMap((other) => [other.name, other.email]).filter((known) => known !== null),
      { code: "personNotFound", next: "refracto people" }
    )
  }

  return person
}

function notFound(
  message: string,
  name: string,
  known: readonly string[],
  details: { code: ErrorCode; next: string }
): CommandError {
  const [closest] = findClosestNames(name, known)

  return new CommandError(`${message}${closest ? ` Did you mean ${closest}?` : ""}`, details)
}

/** The word for each role, as the dashboard has it. */
export const ROLE_NAMES = { admin: "Admin", reviewer: "Reviewer", viewer: "Viewer" } as const satisfies Record<
  Role,
  string
>

export const nameOf = ({ name, email, id }: Pick<Person, "email" | "id" | "name">) => name ?? email ?? id
