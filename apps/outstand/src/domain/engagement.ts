import { z } from "zod"
import { classifyMessage } from "./conversation.ts"
import type { Organization } from "./model"

const id = z.string().trim().min(1).max(150)

export const incoming = z.strictObject({
  workspaceId: id,
  accountId: id,
  thread: z.string().trim().min(1).max(1024),
  sequence: z.number().int().positive(),
  name: id,
  kind: z.enum(["Comment", "Direct message"]),
  body: z.string().trim().min(1).max(60000),
  at: z.iso.datetime(),
  post: id.optional()
})

export type Incoming = z.infer<typeof incoming>

type Chat = Organization["conversations"][number]

type Account = Organization["accounts"][number]

export function acceptsMessage(account: Account, kind: string) {
  if (account.state !== "Connected") {
    return false
  }

  if (account.inbox) {
    return account.inbox === "Replies and DMs" || (kind === "Comment" && account.inbox === "Comments")
  }

  return (
    ["Instagram", "Facebook"].includes(account.platform) ||
    (kind === "Comment" && ["Google Business", "LinkedIn", "Threads", "YouTube"].includes(account.platform))
  )
}

export function receive(w: Organization, account: Account, event: Incoming, id: string) {
  if (
    account.workspaceId !== event.workspaceId ||
    account.id !== event.accountId ||
    !acceptsMessage(account, event.kind)
  ) {
    return false
  }

  if (
    event.post &&
    !w.posts.some(
      (p) => p.id === event.post && p.workspaceId === event.workspaceId && p.channels.includes(account.platform)
    )
  ) {
    return false
  }

  const current = w.conversations.find((c) => c.id === id)
  const sentiment = classifyMessage(event.body)

  if (current) {
    if (
      current.accountId !== account.id ||
      current.workspaceId !== event.workspaceId ||
      current.channel !== account.platform ||
      current.kind !== event.kind ||
      current.post !== event.post ||
      (current.lastSequence ?? 0) >= event.sequence
    ) {
      return false
    }

    current.followUps ??= []
    current.followUps.push({ body: event.body, direction: "inbound", receivedAt: event.at })
    current.sentiment = sentiment
    current.state = "Open"

    // A queued reply only resolves the messages the sender saw.
    if (current.pendingReply) {
      current.pendingReply.resolve = false
    }

    if (current.autoReply?.state === "Automatic") {
      if (current.reply === current.pendingReply?.body) {
        current.reply = ""
      }

      delete current.pendingReply
      current.autoReply.state = "Dismissed"
    } else if (current.autoReply?.state === "Review" || current.autoReply?.state === "Failed") {
      current.autoReply.state = "Dismissed"
    }

    current.lastSequence = event.sequence
  } else {
    w.conversations.unshift({
      id,
      workspaceId: event.workspaceId,
      accountId: account.id,
      channel: account.platform,
      receivedAt: event.at,
      lastSequence: event.sequence,
      post: event.post,
      kind: event.kind,
      name: event.name,
      body: event.body,
      sentiment,
      notes: [],
      reply: "",
      state: "Open"
    })
  }

  return true
}

export function settleReply(chat: Chat, id: string, success: boolean, now: Date) {
  const reply = chat.pendingReply

  if (!reply || reply.id !== id || reply.state !== "Queued") {
    return false
  }

  if (!success) {
    reply.state = "Failed"

    if (chat.autoReply?.state === "Automatic" || chat.autoReply?.state === "Approved") {
      chat.autoReply.state = "Failed"
    }

    return true
  }

  chat.followUps ??= []
  chat.followUps.push({ body: reply.body, direction: "outbound", receivedAt: now.toISOString() })

  if (chat.autoReply?.state === "Automatic" || chat.autoReply?.state === "Approved") {
    chat.autoReply.state = "Sent"
  }

  if (reply.resolve) {
    chat.state = "Done"
  }

  if (chat.reply.trim() === reply.body) {
    chat.reply = ""
  }

  delete chat.pendingReply

  return true
}
