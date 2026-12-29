import { commentSubjectTypes, comments as commentsFeature, defineFormat } from "@better-apps/comments"
import { drizzleAdapter } from "@better-apps/database-drizzle"
import { reactions as reactionsFeature } from "@better-apps/reactions"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { DecisionRefusedError } from "@better-apps/refracto/decisionRefused"
import { isOnMain } from "@better-apps/refracto/engine/mainBranch"
import type { CommentStore, DiscussedRun } from "@better-apps/refracto/review/commentStore"
import { titleOf } from "@better-apps/refracto/review/local/describeRun"
import type {
  CommentPlace,
  Conversation,
  Mention,
  Message,
  Person,
  Picture,
  Shot
} from "@better-apps/refracto/review/model"
import {
  savedMessageSchema,
  savedSubjectSchema,
  type SavedMessage,
  type SavedSubject
} from "@better-apps/refracto/review/schemas"
import type { NewMessage } from "@better-apps/refracto/review/source"
import { BetterAppsError, createBetterApps } from "better-apps"
import { and, asc, desc, eq, isNotNull, isNull, lte } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { attempted } from "./attempted.ts"
import type { commentPictures } from "./commentPictures.ts"
import * as tables from "./database/comments.ts"
import { people } from "./database/schema.ts"
import type { Tell } from "./notices.ts"
import { isOneOf, type D1Database } from "./organizationRecords.ts"
import { shownName } from "./personName.ts"
import type { Reviewer } from "./signIn.ts"

const { comment, commentThread, conversationReads, reaction } = tables

/** How long someone can still undo a deletion. After that, the words are gone for good. */
const UNDO_MS = 10 * 60_000

const NEVER = new Date(0)

const GONE = "This comment is gone. Load the page again."
const NOT_YOURS = "Only the person who wrote a comment can change it."
const NOTE_STAYS = "This note belongs to a review, so nobody can change it here."
const EMPTY = "Write something, or delete the comment."
const NOT_SHOWN = "This run doesn’t show that picture, so nobody can comment on it."

type Thread = typeof commentThread.$inferSelect

type Comment = typeof comment.$inferSelect

/**
 * Keeps the text apart from the names in it and the pictures under it, as the page does. The mentions stay in the message,
 * because Refracto itself tells people about them.
 */
const refractoFormat = defineFormat({
  name: "refracto",
  schema: savedMessageSchema,
  toText: ({ text }) => text,
  mentions: () => []
})

export interface CommentsOptions {
  projectId: string
  reviewer: Reviewer
  /** How the rest of the dashboard calls the person who is looking. */
  me: Person
  pictures: ReturnType<typeof commentPictures>
  /** Rejects when they may not resolve comments, or block an approval with one. */
  checkReviewer(this: void): Promise<void>
  tell: Tell
}

/** What someone wrote, for a list that isn't about a run. */
export interface Said {
  projectId: string
  conversation: Pick<Conversation, "id" | "place">
  /** Null when they deleted it. */
  text: string | null
}

export type Comments = ReturnType<typeof comments>

/** What people say about the runs of all projects. Whoever asks for a project's comments was let into it before. */
export function comments(database: D1Database) {
  const orm = drizzle(database, { casing: "snake_case" })

  const app = createBetterApps({
    database: drizzleAdapter(drizzle(database, { schema: tables, casing: "snake_case" }), { provider: "sqlite" }),
    // Refracto signs people in itself, and passes them along with each call.
    identity: { getActor: async () => null, getActorsFor: async () => [] },
    subjects: {
      branch: {
        getOrgId: ({ subjectId }) => projectOf(subjectId),
        canView: ({ actor, subjectId }) => actor?.orgId === projectOf(subjectId)
      }
    },
    features: [
      commentsFeature({
        subjects: { branch: { canComment: () => true } },
        formats: [refractoFormat],
        additionalFields: { comment: { hiddenAt: { type: "date", required: false } } }
      }),
      reactionsFeature({ subjects: { [commentSubjectTypes.comment]: {} } })
    ]
  })

  const { comments: threads, reactions } = app.api

  /**
   * The oldest comes first. The note of a review is saved together with its first answer, maybe in the same millisecond, and
   * has to come before it. Only a note has an `external` author, which sorts before `user`.
   */
  const readComments = (threadIds: readonly string[]) =>
    orm
      .select()
      .from(comment)
      .where(isOneOf(comment.threadId, threadIds))
      .orderBy(asc(comment.createdAt), asc(comment.authorType), asc(comment.id))

  const readReactions = (threadIds: readonly string[]) =>
    orm
      .select({ commentId: reaction.subjectId, emoji: reaction.emoji, userId: reaction.userId })
      .from(reaction)
      .innerJoin(comment, eq(comment.id, reaction.subjectId))
      .where(and(eq(reaction.subjectType, commentSubjectTypes.comment), isOneOf(comment.threadId, threadIds)))
      .orderBy(asc(reaction.createdAt), asc(reaction.id))

  const readReads = (threadIds: readonly string[], userId: string) =>
    orm
      .select()
      .from(conversationReads)
      .where(and(isOneOf(conversationReads.threadId, threadIds), eq(conversationReads.userId, userId)))

  async function readPlace(threadId: string): Promise<CommentPlace | null> {
    const thread = await orm.select().from(commentThread).where(eq(commentThread.id, threadId)).get()

    return thread ? readSubject(thread).place : null
  }

  async function readNames(userIds: ReadonlySet<string>): Promise<ReadonlyMap<string, string>> {
    const found = await orm
      .select()
      .from(people)
      .where(isOneOf(people.id, Array.from(userIds)))

    return new Map(found.map(({ id, name }) => [id, shownName(name)]))
  }

  /** Opens the comments of one project for one person. */
  function open({ projectId, reviewer, me, pictures, checkReviewer, tell }: CommentsOptions): CommentStore {
    const actor = { userId: reviewer.id, orgId: projectId, roles: [] }
    const author = { type: "user", userId: reviewer.id } as const

    /** The rest of the dashboard knows the person who is looking by another ID. */
    const toOwnId = (id: string) => (id === reviewer.id ? me.id : id)
    const toSavedId = (id: string) => (id === me.id ? reviewer.id : id)

    const renameMentions = (mentions: readonly Mention[], rename: (id: string) => string) =>
      mentions.map((mention) => ({ ...mention, id: rename(mention.id) }))

    async function toBody({ text, mentions, pictures: added }: NewMessage): Promise<SavedMessage> {
      return {
        text,
        mentions: renameMentions(mentions, toSavedId),
        pictures: await Promise.all(added.map((picture) => pictures.save(picture)))
      }
    }

    const describeAbout = async (run: DiscussedRun, place: CommentPlace | null) => ({
      run: { id: run.record.id, title: titleOf(run.record) },
      about: (place && (await run.nameStory(place))) ?? "Whole run"
    })

    const idsOf = (mentions: readonly Mention[]) => mentions.map(({ id }) => toSavedId(id))

    /** Everyone who said something in a conversation. The note of a review has the address of its author. */
    const findSpeakers = async (threadId: string) =>
      (await readComments([threadId])).filter((saved) => !isHidden(saved)).map(({ authorId }) => authorId)

    /** Whoever resolves a comment often says why, and that is the news then. */
    async function describeResolved(run: DiscussedRun, thread: Thread) {
      const saved = (await readComments([thread.id])).filter((message) => !isHidden(message))
      const [first] = saved
      const answer = saved.findLast(({ authorId }) => authorId === reviewer.id)

      return {
        ...(await describeAbout(run, readSubject(thread).place)),
        commentId: (answer ?? first)?.id ?? null,
        news: [{ kind: "resolved" as const, to: first ? [first.authorId] : [] }]
      }
    }

    async function markRead(threadId: string, isUnread = false) {
      const readAt = isUnread ? NEVER : new Date()

      await orm
        .insert(conversationReads)
        .values({ threadId, userId: reviewer.id, readAt, isUnread })
        .onConflictDoUpdate({
          target: [conversationReads.threadId, conversationReads.userId],
          // What they have read stays read when they only want to come back to it.
          set: isUnread ? { isUnread } : { isUnread, readAt }
        })
    }

    async function listThreads({ record }: DiscussedRun): Promise<Thread[]> {
      const found = await orm
        .select()
        .from(commentThread)
        .where(and(eq(commentThread.subjectType, "branch"), eq(commentThread.subjectId, subjectOf(projectId, record))))
        .orderBy(desc(commentThread.createdAt), desc(commentThread.id))

      return found.filter((thread) => belongsTo(thread, record))
    }

    const findNote = ({ notes }: DiscussedRun, { note }: SavedSubject) =>
      note && notes.find(({ id, messages }) => id === note.id && messages[0]?.createdAt === note.createdAt)

    /** A conversation that starts with a note has the note's ID, so that its address stays the same after an answer. */
    const idOf = (run: DiscussedRun, thread: Thread) => findNote(run, readSubject(thread))?.id ?? thread.id

    const find = async (run: DiscussedRun, id: string): Promise<Thread | null> =>
      (await listThreads(run)).find((thread) => idOf(run, thread) === id) ?? null

    /** The note of a review only becomes a saved conversation once someone answers it, reacts to it, or resolves it. */
    async function findOrSave(run: DiscussedRun, id: string): Promise<Thread> {
      const known = await find(run, id)

      if (known) {
        return known
      }

      const note = run.notes.find((conversation) => conversation.id === id)
      const [message] = note?.messages ?? []

      if (!message) {
        throw new DecisionRefusedError(GONE)
      }

      const { name } = message.author

      const created = await attempted(
        threads.createThread(
          {
            ...placeIn(projectId, run),
            metadata: {
              ...describeRunOf(run),
              isBlocking: false,
              place: null,
              picture: null,
              note: { id, createdAt: message.createdAt }
            } satisfies SavedSubject,
            comment: { format: "refracto", body: { text: message.text, mentions: [], pictures: [] } }
          },
          // Reviews know people by their address, and not by their account.
          { author: { type: "external", name, id: message.author.id } }
        )
      )

      // Someone else can have been faster. The database then refuses a second conversation, and the first one counts.
      const thread = await find(run, id)

      if (!thread) {
        throw created instanceof Error ? created : new DecisionRefusedError(GONE)
      }

      return thread
    }

    /** Saves everything at once, because each update replaces all of it. */
    async function setSubject(
      run: DiscussedRun,
      thread: Thread,
      { isBlocking, place }: { isBlocking?: boolean | undefined; place?: CommentPlace | undefined }
    ) {
      const before = readSubject(thread)

      const metadata = {
        ...before,
        ...(place && (await findNewPlace(run, thread, place))),
        isBlocking: isBlocking ?? before.isBlocking
      }

      await threads.updateThread({ threadId: thread.id, metadata }, { author })
    }

    async function findNewPlace(run: DiscussedRun, thread: Thread, place: CommentPlace) {
      if (thread.createdBy !== reviewer.id) {
        await checkReviewer()
      }

      // From now on, it is about what this run shows.
      return { ...describeRunOf(run), place, picture: await findPicture(run, place) }
    }

    async function setDeleted({ id, authorId, authorType }: Comment, isDeleted: boolean) {
      if (authorType !== "user" || authorId !== reviewer.id) {
        throw new DecisionRefusedError(authorType === "external" ? NOTE_STAYS : NOT_YOURS)
      }

      const changed = await orm
        .update(comment)
        .set({ hiddenAt: isDeleted ? new Date() : null })
        .where(and(eq(comment.id, id), isNull(comment.deletedAt)))
        .returning({ id: comment.id })

      if (changed.length === 0 && !isDeleted) {
        throw new DecisionRefusedError("It is too late to bring this comment back.")
      }
    }

    async function edit(saved: Comment, { text, mentions }: { text?: string; mentions?: readonly Mention[] }) {
      const body = savedMessageSchema.parse(saved.body)

      if (saved.authorType !== "user" || saved.authorId !== reviewer.id) {
        throw new DecisionRefusedError(saved.authorType === "external" ? NOTE_STAYS : NOT_YOURS)
      }

      if (text === "" && body.pictures.length === 0) {
        throw new DecisionRefusedError(EMPTY)
      }

      const next = {
        ...body,
        text: text ?? body.text,
        mentions: mentions ? renameMentions(mentions, toSavedId) : body.mentions
      }

      await threads.editComment({ commentId: saved.id, format: "refracto", body: next }, { actor })
    }

    /** Reviews know people by their address, which not everyone may learn. So `id` stands for whoever wrote the note. */
    const toNoteAuthor = (author: Pick<Person, "id" | "name">, id: string): Person =>
      author.id === me.id ? me : { id: `author-of-${id}`, name: shownName(author.name), email: null }

    const describeNote = (note: Conversation): Conversation => ({
      ...note,
      messages: note.messages.map((message) => ({ ...message, author: toNoteAuthor(message.author, note.id) }))
    })

    function describeMessage(
      saved: Comment,
      nameOf: (id: string) => Person,
      { readAt, reactedTo }: { readAt: Date; reactedTo: Message["reactions"] }
    ): Message {
      const isOwn = saved.authorType === "user" && saved.authorId === reviewer.id
      const isDeleted = isHidden(saved)
      const body = isDeleted ? { text: "", mentions: [], pictures: [] } : savedMessageSchema.parse(saved.body)

      return {
        id: saved.id,
        author:
          saved.authorName === null
            ? nameOf(saved.authorId)
            : toNoteAuthor({ id: saved.authorId, name: saved.authorName }, saved.id),
        createdAt: saved.createdAt.toISOString(),
        text: body.text,
        mentions: renameMentions(body.mentions, toOwnId),
        pictures: body.pictures.map(pictures.describe),
        reactions: isDeleted ? [] : reactedTo,
        isEdited: saved.editedAt !== null,
        isDeleted,
        isNew: !isOwn && !isDeleted && saved.createdAt > readAt,
        isEmailed: false
      }
    }

    async function list(run: DiscussedRun): Promise<readonly Conversation[]> {
      const found = await listThreads(run)

      if (found.length === 0) {
        return run.notes.map(describeNote)
      }

      const threadIds = found.map(({ id }) => id)

      const [allComments, allReactions, reads] = await orm.batch([
        readComments(threadIds),
        readReactions(threadIds),
        readReads(threadIds, reviewer.id)
      ])

      const names = await readNames(
        new Set([
          ...allComments.flatMap(({ authorType, authorId }) => (authorType === "user" ? [authorId] : [])),
          ...allReactions.map(({ userId }) => userId),
          ...found.flatMap(({ resolvedBy }) => resolvedBy ?? [])
        ])
      )

      const nameOf = (id: string): Person =>
        id === reviewer.id ? me : { id, name: names.get(id) ?? "Former user", email: null }

      const commentsOf = Map.groupBy(allComments, ({ threadId }) => threadId)
      const reactionsOf = Map.groupBy(allReactions, ({ commentId }) => commentId)
      const readOf = new Map(reads.map((read) => [read.threadId, read]))

      function describeReactions(commentId: string): Message["reactions"] {
        const byEmoji = Map.groupBy(reactionsOf.get(commentId) ?? [], ({ emoji }) => emoji)

        return Array.from(byEmoji, ([emoji, each]) => ({ emoji, people: each.map(({ userId }) => nameOf(userId)) }))
      }

      async function describe(thread: Thread): Promise<Conversation[]> {
        const subject = readSubject(thread)
        const own = findNote(run, subject)
        const note = own && describeNote(own)
        const { readAt, isUnread } = readOf.get(thread.id) ?? { readAt: NEVER, isUnread: false }
        const saved = commentsOf.get(thread.id) ?? []

        const messages = saved
          // A deleted message only keeps its place while there is an answer below it.
          .slice(0, saved.findLastIndex((message) => !isHidden(message)) + 1)
          .map((message) => describeMessage(message, nameOf, { readAt, reactedTo: describeReactions(message.id) }))
          .map((message, index) =>
            note?.messages[0] && index === 0
              ? { ...note.messages[0], id: message.id, reactions: message.reactions }
              : message
          )

        return messages.length === 0
          ? []
          : [
              {
                id: note?.id ?? thread.id,
                messages,
                isUnread: isUnread || messages.some(({ isNew }) => isNew),
                isBlocking: subject.isBlocking,
                resolved:
                  thread.resolvedAt && thread.resolvedBy
                    ? { by: nameOf(thread.resolvedBy), resolvedAt: thread.resolvedAt.toISOString() }
                    : null,
                verdict: note?.verdict ?? null,
                ...(await describePlace(run, subject))
              }
            ]
      }

      const conversations = (await Promise.all(found.map(describe))).flat()
      const known = new Set(conversations.map(({ id }) => id))

      return [...conversations, ...run.notes.filter(({ id }) => !known.has(id)).map(describeNote)]
    }

    async function findComment(run: DiscussedRun, conversationId: string, messageId: string): Promise<Comment> {
      const thread = await findOrSave(run, conversationId)
      const saved = await readComments([thread.id])
      const isNote = run.notes.some(({ id, messages }) => id === conversationId && messages[0]?.id === messageId)
      const found = isNote ? saved[0] : saved.find(({ id }) => id === messageId)

      if (!found) {
        throw new DecisionRefusedError(GONE)
      }

      return found
    }

    return {
      list,
      async start(run, { place, isBlocking, message }) {
        if (isBlocking) {
          await checkReviewer()
        }

        const picture = place && (await findPicture(run, place))

        const metadata: SavedSubject = { ...describeRunOf(run), isBlocking, place, picture, note: null }
        const body = await toBody(message)

        const { thread, comment: written } = await explained(
          threads.createThread(
            { ...placeIn(projectId, run), metadata: { ...metadata }, comment: { format: "refracto", body } },
            { actor }
          )
        )

        await markRead(thread.id)

        tell(async () => ({
          ...(await describeAbout(run, place)),
          commentId: written.id,
          news: [{ kind: "mention", to: idsOf(message.mentions) }]
        }))

        return thread.id
      },
      async update(run, conversationId, { isResolved, isBlocking, isUnread, place }) {
        if (isResolved || isBlocking !== undefined) {
          await checkReviewer()
        }

        const thread = await findOrSave(run, conversationId)

        // This can still be refused, so it comes before anything else is saved.
        if (isBlocking !== undefined || place) {
          await setSubject(run, thread, { isBlocking, place })
        }

        if (isResolved !== undefined) {
          await (isResolved ? threads.resolveThread : threads.reopenThread)({ threadId: thread.id }, { author })

          if (isResolved && !thread.resolvedAt) {
            tell(() => describeResolved(run, thread))
          }
        }

        if (isUnread !== undefined) {
          await markRead(thread.id, isUnread)
        }
      },
      async addMessage(run, conversationId, message) {
        const thread = await findOrSave(run, conversationId)
        const threadId = thread.id
        const body = await toBody(message)
        const { comment: written } = await explained(threads.reply({ threadId, format: "refracto", body }, { actor }))
        await markRead(threadId)

        tell(async () => ({
          ...(await describeAbout(run, readSubject(thread).place)),
          commentId: written.id,
          news: [
            { kind: "mention", to: idsOf(message.mentions) },
            { kind: "reply", to: await findSpeakers(threadId) }
          ]
        }))
      },
      async updateMessage(run, conversationId, messageId, { text, mentions, isDeleted, reaction: chosen }) {
        const saved = await findComment(run, conversationId, messageId)

        if (saved.deletedAt) {
          throw new DecisionRefusedError(GONE)
        }

        if (text !== undefined || mentions) {
          await explained(edit(saved, { text, mentions }))
        }

        if (mentions) {
          const before = new Set(savedMessageSchema.parse(saved.body).mentions.map(({ id }) => id))
          const added = idsOf(mentions).filter((id) => !before.has(id))

          tell(async () => ({
            ...(await describeAbout(run, await readPlace(saved.threadId))),
            commentId: saved.id,
            news: [{ kind: "mention", to: added }]
          }))
        }

        if (isDeleted !== undefined) {
          await setDeleted(saved, isDeleted)
        }

        if (chosen) {
          const target = { subjectType: commentSubjectTypes.comment, subjectId: saved.id, emoji: chosen.emoji }
          const { react, unreact } = reactions
          await explained<object>(chosen.isOn ? react(target, { actor }) : unreact(target, { actor }))
        }
      }
    }
  }

  async function forgetOldest() {
    const since = new Date(Date.now() - UNDO_MS)

    const oldest = await orm
      .select({ id: comment.id, userId: comment.authorId })
      .from(comment)
      .where(and(isNotNull(comment.hiddenAt), lte(comment.hiddenAt, since), isNull(comment.deletedAt)))
      .orderBy(asc(comment.hiddenAt))
      .limit(1)
      .get()

    if (oldest) {
      await threads.deleteComment({ commentId: oldest.id }, { author: { type: "user", userId: oldest.userId } })
    }

    await app.deliverEvents()
  }

  return {
    open,
    /** Finds what people wrote, by the IDs of their messages. Whoever asks says first which projects it may be from. */
    async findSaid(this: void, ids: readonly string[]): Promise<ReadonlyMap<string, Said>> {
      const found = await orm
        .select({ comment, thread: commentThread })
        .from(comment)
        .innerJoin(commentThread, eq(commentThread.id, comment.threadId))
        .where(isOneOf(comment.id, ids))

      return new Map(
        found.map(({ comment: saved, thread }): [string, Said] => {
          const { note, place } = readSubject(thread)

          return [
            saved.id,
            {
              projectId: projectOf(thread.subjectId),
              conversation: { id: note?.id ?? thread.id, place },
              text: isHidden(saved) ? null : savedMessageSchema.parse(saved.body).text
            }
          ]
        })
      )
    },
    /**
     * Deletes the words of a comment for good, once nobody can undo that any more. It does one at a time, because a request
     * can only ask the database so often. It never rejects.
     */
    async cleanUp(this: void): Promise<void> {
      const result = await attempted(forgetOldest())

      if (result instanceof Error) {
        console.error("Some deleted comments are still saved.", result)
      }
    }
  }
}

/** Projects and branches together, so that nobody finds the comments of another project. An ID has no slash. */
const subjectOf = (projectId: string, { branch }: Pick<RunRecord, "branch">) => `${projectId}/${branch}`

const projectOf = (subjectId: string) => subjectId.split("/", 1)[0] ?? ""

const placeIn = (projectId: string, { record }: DiscussedRun) => ({
  subjectType: "branch" as const,
  subjectId: subjectOf(projectId, record)
})

const describeRunOf = ({ record }: DiscussedRun) => ({
  runId: record.id,
  runStartedAt: record.startedAt,
  pullRequest: record.pullRequest?.number ?? null
})

const readSubject = ({ metadata }: Pick<Thread, "metadata">) => savedSubjectSchema.parse(metadata)

const isHidden = ({ hiddenAt, deletedAt }: Comment) => hiddenAt !== null || deletedAt !== null

/**
 * Whether a run shows a conversation: its own, and what was still open from an earlier run when it started. Every run on the
 * main branch stands for itself, and a branch can have another pull request later. The note of a review stays with its run.
 */
function belongsTo(thread: Thread, record: DiscussedRun["record"]): boolean {
  const { runId, runStartedAt, pullRequest, note } = readSubject(thread)

  if (runId === record.id) {
    return true
  }

  const isSamePullRequest = pullRequest === (record.pullRequest?.number ?? null)
  const wasOpen = thread.resolvedAt === null || thread.resolvedAt > new Date(record.startedAt)

  return !note && !isOnMain(record) && isSamePullRequest && runStartedAt < record.startedAt && wasOpen
}

/** Where a conversation is in this run. An earlier run can have shown something that this one doesn't. */
async function describePlace(
  run: DiscussedRun,
  { runId, place, picture }: SavedSubject
): Promise<Pick<Conversation, "isPartMissing" | "oldPicture" | "place">> {
  if (!place || runId === run.record.id) {
    return { place, isPartMissing: false, oldPicture: null }
  }

  const shot = await run.findShot(place)

  // Nothing leads to a story that the run doesn't show, so the conversation is next to the whole run then.
  return shot && hasPart(shot, place)
    ? { place, isPartMissing: false, oldPicture: null }
    : { place: shot && place, isPartMissing: true, oldPicture: picture }
}

/** Older runs, and those of some stories, don't know their parts. */
const hasPart = ({ parts }: Shot, { part }: CommentPlace) =>
  part === null || parts.length === 0 || parts.some(({ name }) => name === part)

async function findPicture(run: DiscussedRun, place: CommentPlace): Promise<Picture | null> {
  const shot = await run.findShot(place)

  if (!shot) {
    throw new DecisionRefusedError(NOT_SHOWN)
  }

  return shot.after ?? shot.before
}

/** Says what is wrong with someone's own input. Everything else is a mistake of this server. */
async function explained<Result>(work: Promise<Result>): Promise<Result> {
  return work.catch((error: Error) => {
    throw error instanceof BetterAppsError ? new DecisionRefusedError(error.message) : error
  })
}
