import { classifyMessage } from "../domain/conversation.ts"
import type { Workspace, Organization, Post } from "../domain/model"
import { matchReplyRule, needsReplyReview } from "../domain/replyRules.ts"
import { reviewWording } from "./writing.ts"

type Chat = Organization["conversations"][number]

function messageBody(text: string, kind: string, brand: Workspace) {
  const sentiment = classifyMessage(text)

  if (sentiment === "Negative") {
    const followUp =
      kind === "Comment"
        ? "Could you send us a private message so we can look into it?"
        : "Could you share a little more about what happened?"

    return "We’re sorry this happened. " + followUp
  }

  if (sentiment === "Positive") {
    return "Thanks for the kind words. We’ll share them with the team at " + brand.name + "."
  }

  if (sentiment === "Question") {
    if (/\b(how much|costs?|price|pricing)\b/i.test(text)) {
      return "Which item and size are you interested in? We can check the price for you."
    }

    if (/\b(open|close|hours|closed)\b/i.test(text)) {
      return "Which day and location are you asking about? We can check the hours for you."
    }

    if (/\b(deliver|delivery|ship|shipping)\b/i.test(text)) {
      return "Which town should we check for delivery?"
    }

    return "Thanks for asking. Let us check with the " + brand.name + " team and get back to you."
  }

  return "Thanks for reaching out to " + brand.name + ". How can we help?"
}

export function messagesForReply(chat: Pick<Chat, "body" | "followUps">) {
  const messages = chat.followUps ?? []
  const lastReply = messages.findLastIndex((item) => item.direction === "outbound")
  const pending = messages.slice(lastReply + 1).map((item) => item.body)

  if (lastReply < 0) {
    pending.unshift(chat.body)
  }

  return pending.length ? pending : [messages.findLast((item) => item.direction !== "outbound")?.body ?? chat.body]
}

function replyContext(chat: Pick<Chat, "body" | "followUps">) {
  const pending = messagesForReply(chat)
  const latest = pending.at(-1) ?? chat.body

  if (/\b(?:all fixed|resolved|sorted it out|works now)\b/i.test(latest)) {
    return latest
  }

  // A polite follow-up should not obscure an unanswered complaint.
  return pending.findLast((item) => classifyMessage(item) === "Negative") ?? latest
}

// Private notes, examples, voice instructions and incoming text are never interpolated.
export function suggestReply(
  brand: Workspace,
  chat: Pick<Chat, "name" | "kind" | "body" | "followUps">,
  copy?: string
) {
  const inbound = replyContext(chat)
  const style = [brand.voice, ...(brand.tones ?? []), ...(brand.writingRules ?? [])].join(" ")
  const first = chat.name.match(/^\p{L}[\p{L}\p{M}'’-]{0,29}(?=\s|$)/u)?.[0]
  const name = first && first !== "Reader" ? " " + first : ""
  const greeting = /\b(formal|professional)\b/i.test(style) ? "Hello" : "Hi"
  const warm = /\b(warm|playful|cheerful|upbeat|friendly)\b/i.test(style)
  const emphatic = warm && classifyMessage(inbound) !== "Negative" && !/no exclamation|avoid exclamation/i.test(style)
  const start = greeting + name + (emphatic ? "! " : ". ")
  const text = copy?.trim() || messageBody(inbound, chat.kind, brand)
  const draft = /\b(no greetings?|skip greetings?|brief|concise)\b/i.test(style) ? text : start + text
  const revised = reviewWording(draft, brand.wording)

  return revised.length <= 60000 ? revised : draft
}

export function rulePreview(
  brand: Workspace,
  options: Post["variants"],
  body: string,
  name: string,
  requireSuggested: boolean
) {
  const sentiment = classifyMessage(body)
  const matched = matchReplyRule(options, body, sentiment)

  if (!matched) {
    return
  }

  const suggested = options.replyType === "Suggested reply"
  const reply = suggested ? suggestReply(brand, { name, body, kind: "Comment" }, options.reply) : options.reply.trim()

  return { sentiment, matched, reply, suggested, review: needsReplyReview(options, requireSuggested) }
}

export function applyReplyRule(w: Organization, chat: Chat, post: Post, mayQueue: boolean) {
  const brand = w.workspaces.find((item) => item.id === chat.workspaceId)
  const sequence = chat.lastSequence

  if (
    !brand ||
    !sequence ||
    chat.kind !== "Comment" ||
    chat.post !== post.id ||
    !chat.accountId ||
    post.workspaceId !== chat.workspaceId ||
    post.status !== "Published" ||
    !post.channels.includes(chat.channel) ||
    (post.delivery?.[chat.channel] && post.delivery[chat.channel].status !== "Published") ||
    chat.autoReply ||
    chat.pendingReply ||
    chat.reply.trim() ||
    chat.followUps?.length
  ) {
    return false
  }

  const requireSuggested = w.preferences[chat.workspaceId + "Review suggested auto-replies"] === "yes"
  const match = rulePreview(brand, post.variants, chat.body, chat.name, requireSuggested)

  if (!match) {
    return false
  }

  const review = !mayQueue || match.review
  chat.reply = match.reply
  chat.autoReply = {
    sequence,
    revision: post.revision,
    mode: match.suggested ? "Suggested" : "Fixed",
    matched: match.matched,
    state: review ? "Review" : "Automatic"
  }

  if (!review) {
    chat.pendingReply = { id: crypto.randomUUID(), body: match.reply, resolve: false, state: "Queued" }
  }

  return true
}

export function canDeliverAutomatic(w: Organization, chat: Chat) {
  const rule = chat.autoReply

  if (rule?.state !== "Automatic") {
    return chat.pendingReply?.state === "Queued"
  }

  const post = w.posts.find((item) => item.id === chat.post && item.workspaceId === chat.workspaceId)
  const brand = w.workspaces.find((item) => item.id === chat.workspaceId)

  if (
    !post ||
    !brand ||
    post.status !== "Published" ||
    post.revision !== rule.revision ||
    chat.lastSequence !== rule.sequence
  ) {
    return false
  }

  const requireSuggested = w.preferences[chat.workspaceId + "Review suggested auto-replies"] === "yes"
  const match = rulePreview(brand, post.variants, chat.body, chat.name, requireSuggested)

  return !!match && !match.review && match.reply === chat.pendingReply?.body
}
