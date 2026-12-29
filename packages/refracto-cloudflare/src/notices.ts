import type { Notice } from "@better-apps/refracto/review/model"
import { readNoticesSchema } from "@better-apps/refracto/review/schemas"
import { drizzle } from "drizzle-orm/d1"
import { attempted } from "./attempted.ts"
import type { Comments } from "./comments.ts"
import { people } from "./database/schema.ts"
import { listOrganizations, type ListOrganizationsOptions } from "./listOrganizations.ts"
import type { KeptMessage, Message, MessagePage, Messenger } from "./messenger.ts"
import { isOneOf, type D1Database } from "./organizationRecords.ts"
import { shownName } from "./personName.ts"
import { NOT_ANSWERING } from "./projectAccess.ts"
import type { Look } from "./projectLists.ts"
import type { ProjectPeople } from "./projectPeople.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const NOTIFICATIONS = "/api/notifications"

/** Someone who has lost a busy project can have many pages in a row with nothing to show. */
const MOST_MORE_PAGES = 5

/** The bell shows "99+" from here on. */
const MOST_COUNTED = 100

/** Something that people should hear about. */
export interface Happening extends Pick<Message, "about" | "commentId" | "run"> {
  /** Everyone hears about it once, for the first reason that fits them. */
  news: readonly { kind: Notice["kind"]; to: readonly string[] }[]
}

/** Works out later who should hear about something, so that nobody waits for it. */
export type Tell = (describe: () => Promise<Happening>) => void

export interface TellOptions {
  projectId: string
  /** Who did it. They don't hear about it themselves. */
  by: Reviewer
  findRecipients: ProjectPeople["findRecipients"]
  describe: () => Promise<Happening>
}

export interface NoticesOptions extends Omit<ListOrganizationsOptions, "person"> {
  messenger: Messenger
  database: D1Database
  comments: Pick<Comments, "findSaid">
}

export type Notices = ReturnType<typeof notices>

/** Tells people what others want from them, and lists it. The messenger keeps that, and the words stay in the database. */
export function notices({ messenger, database, comments, members, records }: NoticesOptions) {
  const orm = drizzle(database, { casing: "snake_case" })

  async function readNames(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const found = await orm.select().from(people).where(isOneOf(people.id, ids))

    return new Map(found.map(({ id, name }) => [id, shownName(name)]))
  }

  async function send({ projectId, by, findRecipients, describe }: TellOptions) {
    const { news, ...happening } = await describe()
    const told = new Set([by.id])

    for (const { kind, to } of news) {
      const recipients = (await findRecipients(to)).filter((id) => !told.has(id))
      recipients.forEach((id) => told.add(id))

      if (recipients.length > 0) {
        await messenger.send(recipients, {
          ...happening,
          kind,
          by: { id: by.id, name: shownName(by.name) },
          projectId
        })
      }
    }
  }

  /** Someone can have lost a project since. Then they see nothing of it anymore. */
  async function readProjectNames(person: Look["person"]): Promise<ReadonlyMap<string, string>> {
    const organizations = await listOrganizations({ person, members, records })

    return new Map(organizations.flatMap(({ projects }) => projects.map(({ id, name }) => [id, name])))
  }

  async function list({ person, openId }: Look, after: string | null) {
    const [first, projects] = await Promise.all([messenger.list(person.id, after), readProjectNames(person)])

    const { messages: shown, next } = await keepShown(first, {
      projects,
      enough: 1,
      readOn: (from) => messenger.list(person.id, from)
    })

    const [said, names] = await Promise.all([
      comments.findSaid(shown.flatMap(({ commentId }) => commentId ?? [])),
      readNames(shown.map(({ by }) => by.id))
    ])

    const describe = ({ projectId, commentId, by, run, ...message }: KeptMessage): Notice => {
      const comment = commentId === null ? undefined : said.get(commentId)
      const own = comment?.projectId === projectId ? comment : undefined

      return {
        ...message,
        by: { id: by.id, name: names.get(by.id) ?? by.name, email: null },
        project: { id: projectId, name: projects.get(projectId) ?? "", isOpen: projectId === openId },
        run,
        conversation: own?.conversation ?? null,
        text: message.kind === "review" ? run.title : (own?.text ?? null)
      }
    }

    return Response.json({ notices: shown.map(describe), next })
  }

  /** Counts only what the list shows. */
  async function countUnread({ person }: Look) {
    const first = await messenger.listUnread(person.id, null)

    // Every open page asks once a minute, and mostly there is nothing new.
    if (first.messages.length === 0 && first.next === null) {
      return Response.json({ count: 0 })
    }

    const { messages } = await keepShown(first, {
      projects: await readProjectNames(person),
      enough: MOST_COUNTED,
      readOn: (from) => messenger.listUnread(person.id, from)
    })

    return Response.json({ count: messages.length })
  }

  async function markRead(request: Request, personId: string) {
    const { data } = readNoticesSchema.safeParse(await request.json().catch(() => null))

    if (!data) {
      return refuse(400, "Say which notification you have read.")
    }

    await messenger.markRead(personId, data.id)

    return Response.json({})
  }

  function open(request: Request, look: Look): Promise<Response> | null {
    const { pathname, searchParams } = new URL(request.url)

    switch (`${request.method} ${pathname}`) {
      case `GET ${NOTIFICATIONS}`:
        return list(look, searchParams.get("after"))
      case `GET ${NOTIFICATIONS}/unread`:
        return countUnread(look)
      case `POST ${NOTIFICATIONS}/read`:
        return markRead(request, look.person.id)
      default:
        return null
    }
  }

  return {
    /** It never rejects. What someone said is saved, even when nobody hears about it. */
    async tell(this: void, options: TellOptions): Promise<void> {
      const result = await attempted(send(options))

      if (result instanceof Error) {
        console.error("Nobody heard about something that happened.", result)
      }
    },
    /** Returns null for every other address. */
    async answer(this: void, request: Request, look: Look): Promise<Response | null> {
      const opened = open(request, look)
      const answer = opened && (await attempted(opened))

      if (answer instanceof Error) {
        console.error("The notifications of someone didn’t load, or stay unread.", answer)

        return refuse(503, NOT_ANSWERING)
      }

      return answer
    }
  }
}

interface KeepShownOptions {
  /** The ones that someone can open. */
  projects: ReadonlyMap<string, string>
  /** With this many, it stops. */
  enough: number
  readOn: (after: string) => Promise<MessagePage>
}

/** Leaves out what someone can't open anymore, and reads on until there is enough. */
async function keepShown(
  { messages, next }: MessagePage,
  options: KeepShownOptions,
  pagesLeft = MOST_MORE_PAGES
): Promise<MessagePage> {
  const { projects, enough, readOn } = options
  const shown = messages.filter(({ projectId }) => projects.has(projectId))

  if (shown.length >= enough || next === null || pagesLeft === 0) {
    return { messages: shown, next }
  }

  const older = await keepShown(await readOn(next), { ...options, enough: enough - shown.length }, pagesLeft - 1)

  return { messages: [...shown, ...older.messages], next: older.next }
}
