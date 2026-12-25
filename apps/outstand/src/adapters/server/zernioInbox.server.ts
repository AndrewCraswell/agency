import { z } from "zod"
import type { Incoming } from "../../domain/engagement"
import { incoming } from "../../domain/engagement.ts"
import type { channelTransport } from "./channelTransport"

type Api = ReturnType<typeof channelTransport>

const id = z.string().min(1).max(1024)
const conversation = z.object({ id, accountId: id, platform: id, participantName: z.string().nullish() })

const message = z.object({
  id,
  accountId: id,
  conversationId: id,
  platform: id,
  direction: z.enum(["incoming", "outgoing"]),
  senderName: z.string().nullish(),
  message: z.string().nullish(),
  createdAt: z.iso.datetime(),
  isDeleted: z.boolean().optional()
})

const comment = z.object({
  id,
  platform: id,
  message: z.string().nullish(),
  createdTime: z.iso.datetime(),
  from: z.object({ name: z.string().nullish(), username: z.string().nullish(), isOwner: z.boolean().optional() })
})

const commentThread = comment.extend({ replies: z.array(comment).max(80).optional() })
const commentReceipt = z.object({ id, platform: id, isReply: z.literal(true) })
const messageReceipt = z.object({ conversationId: id, messageId: id })

type Source = { accountId: string; remoteId: string; kind: string; platform: string }

export async function sendReply(api: Api, source: Source, body: string, key: string) {
  const { accountId, remoteId, kind, platform } = source

  if (kind === "Comment") {
    const result = await api.call(
      "comments/" + encodeURIComponent(remoteId) + "/replies",
      commentReceipt,
      "POST",
      { text: body },
      key
    )

    if (result.platform !== platform) {
      throw new Error("Reply platform mismatch")
    }

    return result.id
  }

  if (kind !== "Direct message") {
    throw new Error("Unknown reply type")
  }

  const result = await api.call(
    "messages",
    messageReceipt,
    "POST",
    { accountId, conversationId: remoteId, message: body },
    key
  )

  if (result.conversationId !== remoteId) {
    throw new Error("Conversation mismatch")
  }

  return result.messageId
}

export const inboxPage = z.strictObject({
  accountId: id,
  workspaceId: id,
  post: id.optional(),
  comments: z.array(commentThread).max(50).default([]),
  conversations: z
    .array(conversation.extend({ messages: z.array(message).max(100) }))
    .max(25)
    .default([])
})

export type InboxPage = z.infer<typeof inboxPage>

type Scope = { accountId: string; workspaceId: string; platform: string; post?: string; remotePost?: string }

export async function readInbox(api: Api, scope: Scope, now: Date) {
  const { accountId, workspaceId, platform, post, remotePost } = scope
  const rows = new Map<string, Omit<Incoming, "sequence">>()

  if (post && remotePost) {
    const data = await api.list("comments", commentThread, { accountId, postId: remotePost })

    for (const parent of data) {
      for (const item of [parent, ...(parent.replies ?? [])]) {
        if (
          item.platform !== platform ||
          !item.id.startsWith(encodeURIComponent(accountId) + ":") ||
          item.id.split(":")[1] !== parent.id.split(":")[1] ||
          item.from.isOwner ||
          !item.message?.trim() ||
          Date.parse(item.createdTime) > now.getTime()
        ) {
          continue
        }

        rows.set(item.id, {
          workspaceId,
          accountId,
          thread: parent.id,
          post,
          kind: "Comment",
          name: item.from.name || item.from.username || "Reader",
          body: item.message,
          at: item.createdTime
        })
      }
    }
  } else if (!post) {
    const threads = await api.list("conversations", conversation, { accountId })

    for (const thread of threads) {
      if (thread.accountId !== accountId || thread.platform !== platform) {
        continue
      }

      const data = await api.list("conversations/" + encodeURIComponent(thread.id) + "/messages", message, {
        accountId
      })

      for (const item of data) {
        if (
          item.accountId !== accountId ||
          item.platform !== platform ||
          item.conversationId !== thread.id ||
          item.direction !== "incoming" ||
          item.isDeleted ||
          !item.message?.trim() ||
          Date.parse(item.createdAt) > now.getTime()
        ) {
          continue
        }

        rows.set(item.id, {
          workspaceId,
          accountId,
          thread: thread.id,
          kind: "Direct message",
          name: item.senderName || thread.participantName || "Reader",
          body: item.message,
          at: item.createdAt
        })
      }
    }
  }

  // Equal timestamps occur in batched webhook deliveries. Preserve provider order within a millisecond.
  const ordered = [...rows].sort((a, b) => Date.parse(a[1].at) - Date.parse(b[1].at))
  const last = new Map<string, number>()

  return ordered.map(([id, row]) => {
    const sequence = Math.max(Date.parse(row.at) * 1000, (last.get(row.thread) ?? 0) + 1)
    last.set(row.thread, sequence)

    return { id, event: incoming.parse({ ...row, sequence }) }
  })
}
