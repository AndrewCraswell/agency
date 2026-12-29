import { CommandError } from "@better-apps/refracto/commandError"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { sortBy } from "es-toolkit"
import { z } from "zod"
import { describeDashboardRun, repeatRun, type OtherRunFlags } from "../otherRun.ts"
import { findTextStream } from "../output.ts"
import { readProjectOfRun } from "../project/findRun.ts"
import { loadDashboardRun } from "../project/loadDashboardRun.ts"
import { openDashboard, type DashboardProject, type ProjectQuestion } from "../project/openDashboard.ts"
import type { KeyStore } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { whileAsking } from "../whileAsking.ts"

const personSchema = z.object({ id: z.string(), name: z.string() })
const boxSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]).readonly()

const placeSchema = z.object({
  changeId: z.string(),
  shotId: z.string(),
  x: z.number(),
  y: z.number(),
  area: boxSchema.nullable(),
  part: z.string().nullable()
})

const messageSchema = z.object({
  id: z.string(),
  author: personSchema,
  createdAt: z.string(),
  text: z.string(),
  pictures: z.array(z.object({ url: z.string() })),
  reactions: z.array(z.object({ emoji: z.string(), people: z.array(personSchema) })),
  isEdited: z.boolean(),
  isDeleted: z.boolean(),
  isNew: z.boolean()
})

const conversationSchema = z.object({
  id: z.string(),
  place: placeSchema.nullable(),
  messages: z.array(messageSchema).min(1),
  isUnread: z.boolean(),
  isBlocking: z.boolean(),
  isPartMissing: z.boolean(),
  resolved: z.object({ by: personSchema, resolvedAt: z.string() }).nullable(),
  verdict: z.enum(["approved", "rejected"]).nullable()
})

export type Place = z.infer<typeof placeSchema>

export type SavedMessage = z.infer<typeof messageSchema>

/** What people said about one thing, with the number that commands know it by. */
export type Comment = z.infer<typeof conversationSchema> & { number: number }

/** Where a message is. */
export interface MessagePlace {
  commentId: string
  messageId: string
}

/** The comments on a run in the dashboard. */
export interface OpenComments {
  dashboard: DashboardProject
  run: RunRecord
  /** The oldest first, so that a number stays the same when someone adds another one. */
  comments: readonly Comment[]
  /** The options that name exactly this run in the next command, with a space in front. */
  options: string
  /** What a script gets about the run. */
  describedRun: ReturnType<typeof describeDashboardRun>
  /** Changes something, and returns the answer. */
  send(this: void, path: string, question: ProjectQuestion): Promise<Response>
  reload(this: void): Promise<readonly Comment[]>
}

/** Opens the comments on a run, or on the newest one. */
export async function openComments(flags: OtherRunFlags, keys: KeyStore): Promise<OpenComments> {
  const { run: name, project } = flags
  const dashboard = await openDashboard(project ?? (name && readProjectOfRun(name)), keys)
  const { run, ...standing } = await wait("Getting the run", loadDashboardRun(dashboard, name))
  const address = `runs/${encodeURIComponent(run.id)}/conversations`

  async function ask(path: string, question?: ProjectQuestion): Promise<Response> {
    const response = await dashboard.ask(`${address}${path}`, question)

    if (!response) {
      throw new CommandError("You can't open this run anymore, or it's gone.", { code: "noRun" })
    }

    return response
  }

  async function load(): Promise<readonly Comment[]> {
    const found = await dashboard.read(await ask(""), z.array(conversationSchema))

    return sortBy(found, [({ messages }) => messages[0]!.createdAt, ({ id }) => id]).map((comment, index) => ({
      ...comment,
      number: index + 1
    }))
  }

  return {
    dashboard,
    run,
    comments: await wait("Getting the comments", load()),
    options: repeatRun(run.id, flags),
    describedRun: describeDashboardRun(run, { ...standing, projectAddress: dashboard.address }),
    send: (path, question) => wait("Saving", ask(path, question)),
    reload: () => wait("Getting the comments", load())
  }
}

/** Finds a comment by its number or ID. */
export function findComment({ comments, options }: OpenComments, name: string): Comment {
  const comment = comments.find(({ id, number }) => id === name || String(number) === name)

  if (!comment) {
    throw missingComment(name, options)
  }

  return comment
}

/** Finds a message, such as `2` for the start of the second comment, and `2.1` for the first answer to it. */
export function findMessage(open: OpenComments, name: string): MessagePlace {
  const [, commentId, messageId] = /^([\w-]+)\/([\w-]+)$/.exec(name) ?? []

  // A deleted message isn't in the list anymore, and its author can still bring it back.
  if (commentId && messageId) {
    return { commentId, messageId }
  }

  const [comment = "", answer = "0"] = name.split(".")
  const { id, messages } = findComment(open, comment)
  const message = /^\d+$/.test(answer) ? messages[Number(answer)] : undefined

  if (!message) {
    throw missingComment(name, open.options)
  }

  return { commentId: id, messageId: message.id }
}

const missingComment = (name: string, options: string) =>
  new CommandError(`This run has no comment ${name}.`, {
    code: "commentNotFound",
    next: `refracto comments --all${options}`,
    nextReason: "See all of them"
  })

async function wait<Answer>(what: string, work: Promise<Answer>): Promise<Answer> {
  const output = findTextStream()

  return whileAsking(what, await readTerminal(output), output, work)
}
