import { NovuCore } from "@novu/api/core.js"
import { subscribersNotificationsList } from "@novu/api/funcs/subscribersNotificationsList.js"
import { subscribersNotificationsMarkAllAsRead } from "@novu/api/funcs/subscribersNotificationsMarkAllAsRead.js"
import { subscribersNotificationsMarkAsRead } from "@novu/api/funcs/subscribersNotificationsMarkAsRead.js"
import { trigger } from "@novu/api/funcs/trigger.js"
import type { InboxNotificationDto } from "@novu/api/models/components/inboxnotificationdto.js"
import { NovuError } from "@novu/api/models/errors/novuerror.js"
import type { SubscribersControllerGetSubscriberNotificationsRequest } from "@novu/api/models/operations/subscriberscontrollergetsubscribernotifications.js"
import type { KeptMessage, Message, MessagePage, Messenger } from "./messenger.ts"
import { KINDS, OURS, workflowOf } from "./novuWorkflows.ts"

const TIMEOUT_MS = 8000

/** The library itself tries again for an hour. Nobody waits that long for a list. */
const RETRIES = {
  strategy: "backoff",
  backoff: { initialInterval: 200, maxInterval: 1000, exponent: 2, maxElapsedTime: 2000 },
  retryConnectionErrors: true
} as const

const PER_PAGE = 20

/** Novu lists no more at once. */
const MOST_AT_ONCE = 100

/** Other apps can send to the same people. Their notifications are neither listed nor marked. */
const ONLY_OURS = { data: JSON.stringify(OURS) }

/** One request can't reach more people. */
const MOST_PEOPLE = 100

/** Novu refuses longer texts next to a notification. */
const MOST_LETTERS = 256

export interface NovuOptions {
  /** The secret key of one environment. */
  secretKey: string
  /** Such as `https://eu.api.novu.co`. Without it, Novu's servers in the United States answer. */
  server?: string | undefined
}

/** Lets Novu bring the messages. Its workflows are in `novuWorkflows.ts`. */
export function novuMessenger({ secretKey, server }: NovuOptions): Messenger {
  const novu = new NovuCore({ secretKey, serverURL: server, timeoutMs: TIMEOUT_MS, retryConfig: RETRIES })

  async function readPage(request: SubscribersControllerGetSubscriberNotificationsRequest): Promise<MessagePage> {
    const found = await subscribersNotificationsList(novu, { ...request, ...ONLY_OURS })

    if (!found.ok) {
      return orNothingYet(found.error, { messages: [], next: null })
    }

    const { data, hasMore } = found.value.result

    return { messages: data.flatMap(toMessage), next: hasMore ? (data.at(-1)?.id ?? null) : null }
  }

  return {
    async send(personIds, message) {
      const payload = toPayload(message)

      for (let start = 0; start < personIds.length; start += MOST_PEOPLE) {
        const people = personIds.slice(start, start + MOST_PEOPLE)
        // Novu sees by the ID when the library tries again.
        const transactionId = crypto.randomUUID()
        const to = people.map((subscriberId) => ({ subscriberId }))
        const sent = await trigger(novu, { workflowId: workflowOf(message.kind), to, payload, transactionId })

        if (!sent.ok) {
          throw sent.error
        }
      }
    },
    list: (personId, after) => readPage({ subscriberId: personId, limit: PER_PAGE, after: after ?? undefined }),
    // Novu can also count them, but not by project.
    listUnread: (personId, after) =>
      readPage({ subscriberId: personId, limit: MOST_AT_ONCE, after: after ?? undefined, read: false }),
    async markRead(personId, id) {
      const marked =
        id === null
          ? await subscribersNotificationsMarkAllAsRead(novu, ONLY_OURS, personId)
          : await subscribersNotificationsMarkAsRead(novu, { subscriberId: personId, notificationId: id })

      if (!marked.ok) {
        orNothingYet(marked.error, null)
      }
    }
  }
}

/** Novu only knows someone after their first message. Until then, it says that there is no such person. */
function orNothingYet<Nothing>(error: Error, nothing: Nothing): Nothing {
  const isUnknown =
    error instanceof NovuError &&
    (error.statusCode === 404 || (error.statusCode === 400 && /not found/i.test(`${error.message} ${error.body}`)))

  if (!isUnknown) {
    throw error
  }

  return nothing
}

/** The same names as in the workflows. */
const toPayload = ({ kind, by, projectId, run, about, commentId }: Message) => ({
  kind,
  by: by.id,
  byName: shorten(by.name),
  project: projectId,
  run: run.id,
  runTitle: shorten(run.title),
  about: shorten(about),
  comment: commentId ?? ""
})

const shorten = (text: string) => (text.length > MOST_LETTERS ? `${text.slice(0, MOST_LETTERS - 1)}…` : text)

/** Leaves out what isn't complete. */
function toMessage({ id, createdAt, isRead, data = {} }: InboxNotificationDto): KeptMessage[] {
  const read = (name: keyof ReturnType<typeof toPayload>) => String(data[name] ?? "")
  const kind = KINDS.find((known) => known === data.kind)

  return kind && data.project && data.run
    ? [
        {
          id,
          createdAt,
          isUnread: !isRead,
          kind,
          by: { id: read("by"), name: read("byName") },
          projectId: read("project"),
          run: { id: read("run"), title: read("runTitle") },
          about: read("about"),
          commentId: read("comment") || null
        }
      ]
    : []
}
