import type { ComponentChange, RunBrief } from "@better-apps/refracto/review/briefStore"
import type { ProjectSummary, Shot } from "@better-apps/refracto/review/model"
import { sql } from "drizzle-orm"
import {
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
  type AnySQLiteColumn
} from "drizzle-orm/sqlite-core"

/** Everything about an organization goes when the organization goes. */
const GOES_ALONG = { onDelete: "cascade" } as const

const createdAt = () =>
  integer({ mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())

const partOf = (column: () => AnySQLiteColumn) => text().notNull().references(column, GOES_ALONG)

/** An organization, or a team of one. WorkOS knows its people and their roles. */
export const organizations = sqliteTable("organizations", {
  id: text().primaryKey(),
  workosId: text().notNull().unique("organizations_workos_id"),
  name: text().notNull(),
  /** What someone can do who joins with an address at one of the organization's domains. */
  newPeopleRole: text({ enum: ["reviewer", "viewer"] })
    .notNull()
    .default("reviewer"),
  createdAt: createdAt(),
  /** While one request changes its people, so that someone always stays admin. */
  busyUntil: integer({ mode: "timestamp_ms" })
})

/** One folder in one repository. */
export const projects = sqliteTable(
  "projects",
  {
    id: text().primaryKey(),
    organizationId: partOf(() => organizations.id),
    name: text().notNull(),
    /** The service that keeps the repository, such as `github`. */
    host: text().notNull(),
    /** The service's own ID. The repository keeps it when its name changes. */
    repositoryId: text().notNull(),
    /** Such as `ada/shop`. */
    repository: text().notNull(),
    folder: text().notNull(),
    /** Whether everyone in the organization can open it, or only its teams. */
    isOpenToEveryone: integer({ mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    /** When the server last looked for new runs. CI saves them without telling it. */
    checkedAt: integer({ mode: "timestamp_ms" })
  },
  (table) => [
    // A run only says which folder it is from, so that has to lead to one project.
    unique("projects_place").on(table.host, table.repositoryId, table.folder),
    unique("projects_of_organization").on(table.organizationId, table.id)
  ]
)

/**
 * Projects that are gone, but whose files may still be there. They have no organization here, because their files have
 * to go even when the organization goes.
 */
export const deletedProjects = sqliteTable(
  "deleted_projects",
  {
    id: text().primaryKey(),
    organizationId: text().notNull(),
    /** A workflow that still runs can save new files, so this never ends. */
    checkAt: integer({ mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("deleted_projects_check").on(table.checkAt)]
)

/** What the list of projects shows of one, besides its name and place. */
export type ProjectState = Pick<ProjectSummary, "isSettingUp" | "newestRun" | "pictures" | "storyCount" | "waiting">

/** With a fingerprint of the runs that it is from. */
export type SavedState = ProjectState & { runs: string }

/**
 * How each project is doing. The runs in its files decide that, and this only saves reading the files of every project at
 * once. A project whose runs nobody has counted yet isn't here.
 */
export const projectStates = sqliteTable("project_states", {
  projectId: text()
    .primaryKey()
    .references(() => projects.id, GOES_ALONG),
  state: text({ mode: "json" }).$type<ProjectState>().notNull(),
  /** A fingerprint of the runs that the state is from. With other runs, the state is old. */
  runs: text().notNull()
})

/**
 * What lists show of each run, so that they don't read its results. The files of the runs decide that. A run that no list
 * has shown yet isn't here.
 */
export const runs = sqliteTable(
  "runs",
  {
    projectId: partOf(() => projects.id),
    id: text().notNull(),
    /** Tells which file the row is from. With another one, the row is old. */
    version: text().notNull(),
    commit: text().notNull(),
    /** The name, in small letters. For someone who has never said it, it is their address. */
    author: text().notNull(),
    /** In small letters. */
    authorEmail: text().notNull(),
    /** False for a run of named stories. */
    isListed: integer({ mode: "boolean" }).notNull(),
    brief: text({ mode: "json" }).$type<RunBrief>().notNull(),
    /** The pictures in it that weren't in the storage. A later run can bring one, and then the row is old. */
    missingPictures: text({ mode: "json" }).$type<readonly string[]>().notNull()
  },
  (table) => [primaryKey({ columns: [table.projectId, table.id] })]
)

/** What each of those runs does to a component, for pages that show many runs at once. It is as new as the row of the run. */
export const componentChanges = sqliteTable(
  "component_changes",
  {
    projectId: text().notNull(),
    runId: text().notNull(),
    componentId: text().notNull(),
    /** Null when nobody has to look at the component in this run anymore. */
    waiting: text({ mode: "json" }).$type<ComponentChange["waiting"]>(),
    /** When someone approved a change to it. */
    approvedAt: text(),
    /** The first of the changes that someone approved. */
    shot: text({ mode: "json" }).$type<Shot>()
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.runId, table.componentId] }),
    foreignKey({
      name: "component_changes_run",
      columns: [table.projectId, table.runId],
      foreignColumns: [runs.projectId, runs.id]
    }).onDelete("cascade"),
    index("component_changes_approved")
      .on(table.projectId, table.componentId, table.runId, table.approvedAt)
      .where(sql`${table.approvedAt} is not null`)
  ]
)

/** Decides who sees a project. It doesn't change what someone may do there. */
export const teams = sqliteTable(
  "teams",
  {
    id: text().primaryKey(),
    organizationId: partOf(() => organizations.id),
    name: text().notNull(),
    /** Later projects too. */
    hasAllProjects: integer({ mode: "boolean" }).notNull().default(false),
    createdAt: createdAt()
  },
  (table) => [
    unique("teams_name").on(table.organizationId, table.name),
    unique("teams_of_organization").on(table.organizationId, table.id)
  ]
)

export const teamPeople = sqliteTable(
  "team_people",
  { teamId: partOf(() => teams.id), userId: text().notNull() },
  (table) => [primaryKey({ columns: [table.userId, table.teamId] }), index("team_people_team").on(table.teamId)]
)

/** WorkOS knows the names, too. Asking it for everyone in forty teams would take too long. */
export const people = sqliteTable("people", { id: text().primaryKey(), name: text().notNull() })

/** Both have to be of the same organization, so a team can never open the project of another one. */
export const teamProjects = sqliteTable(
  "team_projects",
  { organizationId: text().notNull(), teamId: text().notNull(), projectId: text().notNull() },
  (table) => [
    primaryKey({ columns: [table.projectId, table.teamId] }),
    index("team_projects_team").on(table.organizationId, table.teamId),
    foreignKey({
      name: "team_projects_of_team",
      columns: [table.organizationId, table.teamId],
      foreignColumns: [teams.organizationId, teams.id]
    }).onDelete("cascade"),
    foreignKey({
      name: "team_projects_of_project",
      columns: [table.organizationId, table.projectId],
      foreignColumns: [projects.organizationId, projects.id]
    }).onDelete("cascade")
  ]
)

/** Who was asked to review a pull request, or a run without one. What they said is saved with the run. */
export const runReviewers = sqliteTable(
  "run_reviewers",
  {
    projectId: partOf(() => projects.id),
    /** Such as `pull request 7`. */
    place: text().notNull(),
    userId: text().notNull(),
    /** The run doesn't wait for them. */
    isOptional: integer({ mode: "boolean" }).notNull(),
    askedBy: text().notNull(),
    createdAt: createdAt()
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.place, table.userId] }),
    index("run_reviewers_user").on(table.userId)
  ]
)

/** Someone from outside, who sees this one project. They may not have an account yet, so their address stands for them. */
export const guests = sqliteTable(
  "guests",
  {
    projectId: partOf(() => projects.id),
    /** In small letters. */
    email: text().notNull(),
    role: text({ enum: ["reviewer", "viewer"] }).notNull(),
    /** Their account at WorkOS. Null for someone who was only added by their address, and they aren't in any list. */
    userId: text(),
    createdAt: createdAt()
  },
  (table) => [primaryKey({ columns: [table.projectId, table.email] }), index("guests_email").on(table.email)]
)

/**
 * People who were invited and haven't answered yet. WorkOS sends the emails and knows how long each one works. This keeps what
 * else an admin chose, and says that the person isn't in the organization yet.
 */
export const invitations = sqliteTable(
  "invitations",
  {
    /** The same as at WorkOS. */
    id: text().primaryKey(),
    organizationId: partOf(() => organizations.id),
    /** In small letters. */
    email: text().notNull(),
    role: text({ enum: ["admin", "reviewer", "viewer"] }).notNull(),
    /** The only project that they will be able to open. Null for someone who joins the organization. */
    projectId: text().references(() => projects.id, { onDelete: "cascade" }),
    /** A team can be gone by the time that they answer. */
    teamIds: text({ mode: "json" }).$type<readonly string[]>().notNull(),
    /** The name of the person who invited them, as it was then. */
    invitedBy: text().notNull(),
    expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
    /** While one request works on it, so that nobody joins with a role that an admin changes at the same moment. */
    busyUntil: integer({ mode: "timestamp_ms" })
  },
  (table) => [unique("invitations_email").on(table.organizationId, table.email)]
)

/**
 * People whom an admin removed. Someone with the organization's own address could join again by themselves, so this
 * keeps them out until an admin invites them.
 */
export const removedPeople = sqliteTable(
  "removed_people",
  {
    organizationId: partOf(() => organizations.id),
    userId: text().notNull(),
    /** In small letters. It also keeps them out with a new account. */
    email: text().notNull(),
    createdAt: createdAt()
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.userId] }),
    index("removed_people_email").on(table.organizationId, table.email)
  ]
)

/**
 * Connections to someone's account at another service that were renewed a moment ago. Nobody can use them with the database
 * alone, because each is encrypted with the key that it replaces, and only the person's cookie has that.
 */
export const renewals = sqliteTable("renewals", {
  /** A fingerprint of the key that was used up. */
  id: text().primaryKey(),
  /** Empty while someone is still renewing it. */
  result: text(),
  endsAt: integer({ mode: "timestamp_ms" }).notNull()
})

/** Terminals where someone is signed in. Deleting one takes its token back. */
export const terminals = sqliteTable(
  "terminals",
  {
    /** A fingerprint of the token, which only the terminal has. */
    id: text().primaryKey(),
    userId: text().notNull(),
    endsAt: integer({ mode: "timestamp_ms" }).notNull()
  },
  (table) => [index("terminals_user").on(table.userId), index("terminals_end").on(table.endsAt)]
)

/**
 * Terminals that wait for someone to say yes in the browser, to a sign-in or to the connection of an account. Each one only
 * works for a few minutes.
 */
export const terminalSignIns = sqliteTable("terminal_sign_ins", {
  /** A fingerprint of the secret that only the command has. */
  id: text().primaryKey(),
  /** A fingerprint of the code that people see. */
  code: text().notNull().unique("terminal_sign_ins_code"),
  computer: text().notNull(),
  system: text({ enum: ["windows", "macos", "linux"] }),
  state: text({ enum: ["waiting", "approved", "connected", "declined", "stopped"] })
    .notNull()
    .default("waiting"),
  /** Whoever said yes. For a connection, it is the terminal's own person from the start, and nobody else can say yes. */
  userId: text(),
  endsAt: integer({ mode: "timestamp_ms" }).notNull(),
  /** The service where the terminal wants to connect an account, such as `github.com`. Null for a sign-in. */
  host: text(),
  /** What the service sent back, encrypted. It works once, and goes away before anyone uses it. */
  exchange: text(),
  /** What the connected account is called there. */
  account: text(),
  /** Why the last try to connect didn't work. People can try again while the terminal waits. */
  problem: text({ enum: ["interrupted", "unavailable"] })
})

/** How often someone tried something that has a limit. */
export const tries = sqliteTable("tries", {
  /** A fingerprint of what was tried, and by whom. */
  id: text().primaryKey(),
  count: integer().notNull(),
  /** Then they start over. */
  endsAt: integer({ mode: "timestamp_ms" }).notNull()
})
