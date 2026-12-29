import { sql } from "drizzle-orm"
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

/**
 * The tables of `@better-apps/comments`, `@better-apps/reactions`, and their events. They have to be as those packages
 * describe them, so `better-apps generate` writes them, and only the comments here are ours.
 */
const AUTHOR_KINDS = ["user", "external", "guest", "system"] as const

const moment = () => integer({ mode: "timestamp_ms" })

/** A conversation. Its organization is the project, and what it is about is a branch of it. */
export const commentThread = sqliteTable(
  "comment_thread",
  {
    id: text().primaryKey(),
    orgId: text().default("").notNull(),
    subjectType: text().notNull(),
    subjectId: text().notNull(),
    visibility: text().default("default").notNull(),
    anchorKind: text(),
    anchor: text({ mode: "json" }),
    anchorVersion: text(),
    status: text({ enum: ["open", "resolved"] })
      .default("open")
      .notNull(),
    resolvedAt: moment(),
    resolvedBy: text(),
    resolvedByType: text({ enum: AUTHOR_KINDS }),
    createdBy: text().notNull(),
    createdByType: text({ enum: AUTHOR_KINDS }).default("user").notNull(),
    createdAt: moment().notNull(),
    lastActivityAt: moment().notNull(),
    commentCount: integer().default(0).notNull(),
    metadata: text({ mode: "json" })
  },
  (table) => [
    index("comment_thread_by_activity").on(table.subjectType, table.subjectId, table.orgId, table.lastActivityAt),
    index("comment_thread_by_creation").on(table.subjectType, table.subjectId, table.orgId, table.createdAt),
    // This one is ours. Two people can answer the note of a review at the same moment, and only one of them starts its
    // conversation. Every other conversation has no note, and SQLite never takes two missing values for the same.
    // drizzle-kit cuts an expression at each comma, so these have none.
    uniqueIndex("comment_thread_of_note").on(
      table.subjectId,
      sql`${table.metadata} ->> '$.runId'`,
      sql`${table.metadata} ->> '$.note.id'`,
      sql`${table.metadata} ->> '$.note.createdAt'`
    )
  ]
)

export const comment = sqliteTable(
  "comment",
  {
    id: text().primaryKey(),
    threadId: text()
      .notNull()
      .references(() => commentThread.id, { onDelete: "cascade" }),
    orgId: text().default("").notNull(),
    authorType: text({ enum: AUTHOR_KINDS }).notNull(),
    authorId: text().notNull(),
    authorName: text(),
    format: text().default("text").notNull(),
    body: text({ mode: "json" }),
    bodyText: text().default("").notNull(),
    createdAt: moment().notNull(),
    editedAt: moment(),
    deletedAt: moment(),
    metadata: text({ mode: "json" }),
    /** Ours. Its author deleted it, and can still undo that for a few minutes. */
    hiddenAt: moment()
  },
  (table) => [
    index("comment_by_thread").on(table.threadId, table.createdAt),
    index("comment_by_author").on(table.authorType, table.authorId),
    index("comment_by_hiding").on(table.hiddenAt)
  ]
)

export const reaction = sqliteTable(
  "reaction",
  {
    id: text().primaryKey(),
    orgId: text().default("").notNull(),
    subjectType: text().notNull(),
    subjectId: text().notNull(),
    userId: text().notNull(),
    emoji: text().notNull(),
    slot: integer().default(0).notNull(),
    createdAt: moment().notNull()
  },
  (table) => [
    uniqueIndex("reaction_by_user").on(table.subjectType, table.subjectId, table.orgId, table.userId, table.emoji),
    uniqueIndex("reaction_slot").on(table.subjectType, table.subjectId, table.orgId, table.userId, table.slot),
    index("reaction_by_emoji").on(table.subjectType, table.subjectId, table.orgId, table.emoji, table.createdAt),
    index("reaction_of_user").on(table.userId)
  ]
)

export const reactionRemoval = sqliteTable(
  "reaction_removal",
  { id: text().primaryKey(), createdAt: moment().notNull() },
  (table) => [index("reaction_removal_by_time").on(table.createdAt)]
)

export const reactionMove = sqliteTable(
  "reaction_move",
  {
    id: text().primaryKey(),
    toOrgId: text().default("").notNull(),
    deleted: integer({ mode: "boolean" }).default(false).notNull(),
    claim: text().notNull(),
    heldAt: moment().notNull()
  },
  (table) => [index("reaction_move_by_time").on(table.heldAt)]
)

export const betterAppsEvent = sqliteTable(
  "better_apps_event",
  {
    id: text().primaryKey(),
    feature: text().notNull(),
    type: text().notNull(),
    data: text({ mode: "json" }),
    actor: text({ mode: "json" }),
    author: text({ mode: "json" }),
    silent: integer({ mode: "boolean" }).default(false).notNull(),
    createdAt: moment().notNull(),
    availableAt: moment().notNull(),
    attempts: integer().default(0).notNull(),
    lastError: text()
  },
  (table) => [index("better_apps_event_available").on(table.availableAt)]
)

/** What each person has read of a conversation. This table is ours alone. */
export const conversationReads = sqliteTable(
  "conversation_reads",
  {
    threadId: text()
      .notNull()
      .references(() => commentThread.id, { onDelete: "cascade" }),
    userId: text().notNull(),
    /** Messages from after this are new to them. */
    readAt: moment().notNull(),
    /** They marked it as unread themselves. */
    isUnread: integer({ mode: "boolean" }).notNull().default(false)
  },
  (table) => [primaryKey({ columns: [table.threadId, table.userId] })]
)
