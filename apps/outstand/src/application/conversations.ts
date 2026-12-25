import type { Organization } from "../domain/model"

type Chat = Organization["conversations"][number]

function validConversationChange(before: Chat, next: Chat) {
  const expected = { ...before, reply: next.reply, state: next.state, notes: next.notes }
  const pending = next.pendingReply
  const rule = before.autoReply

  if (pending && pending.id !== before.pendingReply?.id) {
    if (
      !before.accountId ||
      before.pendingReply?.state === "Queued" ||
      pending.state !== "Queued" ||
      !pending.body.trim() ||
      pending.body !== next.reply.trim()
    ) {
      return false
    }

    expected.pendingReply = pending

    if (rule && (rule.state === "Review" || rule.state === "Failed")) {
      if (rule.sequence !== before.lastSequence) {
        return false
      }

      expected.autoReply = { ...rule, state: "Approved" }
    }
  } else if (rule?.state === "Review" && next.autoReply?.state === "Dismissed" && !next.reply) {
    expected.autoReply = { ...rule, state: "Dismissed" }
  }

  // Compare the immutable fields separately from optional state added after ingestion.
  const { autoReply, pendingReply, ...original } = expected
  const { autoReply: submitted, pendingReply: queued, ...rest } = next

  return JSON.stringify([original, autoReply, pendingReply]) === JSON.stringify([rest, submitted, queued])
}

export function validConversationChanges(before: Chat[], after: Chat[]) {
  const prior = new Map(before.map((chat) => [chat.id, chat]))

  return (
    before.length === after.length &&
    after.every((chat) => {
      const old = prior.get(chat.id)

      return !!old && validConversationChange(old, chat)
    })
  )
}

export function dismissReply(w: Organization, id: string) {
  const chat = w.conversations.find((item) => item.id === id)

  if (chat?.autoReply?.state !== "Review" || chat.pendingReply) {
    return false
  }

  chat.reply = ""
  chat.autoReply.state = "Dismissed"

  return true
}

export function updateConversation(w: Organization, id: string, values: Partial<Pick<Chat, "reply" | "notes">>) {
  const c = w.conversations.find((item) => item.id === id)

  if (!c) {
    return false
  }

  Object.assign(c, values)

  return true
}

export function moveConversation(w: Organization, id: string, from: Chat["state"], next: Chat["state"]) {
  const c = w.conversations.find((item) => item.id === id)

  if (!c || c.state !== from) {
    return false
  }

  c.state = next

  return true
}

export function saveReply(w: Organization, id: string, reply: string, resolve: boolean) {
  const item = w.conversations.find((c) => c.id === id)

  if (!item) {
    return false
  }

  item.reply = reply

  if (resolve) {
    item.state = "Done"
  }

  delete w.preferences["resolve-reply-" + id]
  w.preferences.selectedConversation = id

  return true
}

export function queueReply(w: Organization, id: string, text: string, resolve: boolean) {
  const chat = w.conversations.find((c) => c.id === id)
  const body = text.trim()

  if (!chat?.accountId || chat.pendingReply?.state === "Queued" || !body || body.length > 60000) {
    return false
  }

  if (chat.autoReply?.state === "Review" || chat.autoReply?.state === "Failed") {
    if (chat.lastSequence !== chat.autoReply.sequence) {
      return false
    }

    chat.autoReply.state = "Approved"
  }

  chat.reply = body
  chat.pendingReply = { id: crypto.randomUUID(), body, resolve, state: "Queued" }

  return true
}

export function markRead(w: Organization, alerts: Organization["alerts"]) {
  const ids = new Set(alerts.map((a) => a.id))

  for (const alert of w.alerts) {
    if (ids.has(alert.id)) {
      alert.read = true
    }
  }
}
