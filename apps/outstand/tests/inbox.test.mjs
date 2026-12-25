import assert from "node:assert/strict"
import { test } from "node:test"
import { dismissReply, queueReply, validConversationChanges } from "../src/application/conversations.ts"
import { applyReplyRule, canDeliverAutomatic, rulePreview, suggestReply } from "../src/application/replySuggestions.ts"
import { classifyMessage, recordSampleMessage } from "../src/domain/conversation.ts"
import { receive, settleReply } from "../src/domain/engagement.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"
import { matchReplyRule, replyRuleError } from "../src/domain/replyRules.ts"

const brand = {
  ...newWorkspace("Neighborhood Books"),
  voice: "Warm and upbeat",
  wording: [{ avoid: "team", prefer: "booksellers" }]
}

const rule = { auto: "on", keywords: "how much, price", reply: "The paperback is $20.", replyType: "Suggested reply" }
const account = { id: "shop", workspaceId: brand.id, platform: "Instagram", state: "Connected" }

const comment = {
  workspaceId: brand.id,
  accountId: account.id,
  thread: "remote",
  sequence: 1,
  name: "Lee Smith",
  kind: "Comment",
  body: "How much?",
  at: "2026-01-01T00:00:00Z",
  post: "book"
}

function setup(variants = rule) {
  const post = { ...createPost("Text", brand.id), id: "book", channels: ["Instagram"], status: "Published", variants }
  const w = { workspaces: [brand], posts: [post], conversations: [], preferences: {} }
  assert.equal(receive(w, account, comment, "reader"), true)

  return { w, post, chat: w.conversations[0] }
}

await test("sentiment recognizes questions, mixed complaints, praise, neutral updates and sample follow-ups", () => {
  const cases = [
    ["Where can I buy this", "Question"],
    ["I love it! How much?", "Question"],
    ["Great service but my order is missing. Can you help?", "Negative"],
    ["Not happy", "Negative"],
    ["no problems at all!", "Positive"],
    ["😍", "Positive"],
    ["See you at four.", "Neutral"]
  ]

  for (const [body, expected] of cases) {
    assert.equal(classifyMessage(body), expected, body)
  }

  const { w, chat } = setup()
  assert.equal(chat.sentiment, "Question")
  assert.ok(recordSampleMessage(w, chat.id, "It's broken", "inbound", comment.at))
  assert.equal(chat.sentiment, "Negative")
})

await test("suggestions use the latest message and brand wording while excluding private material", () => {
  const { chat } = setup()
  chat.notes.push("Internal offer")
  chat.followUps = [{ body: "Fantastic!", direction: "inbound" }]
  const draft = suggestReply(brand, chat)
  assert.match(draft, /Hi Lee!.*booksellers at Neighborhood Books/)
  assert.doesNotMatch(draft, /Internal offer|price/)
  assert.match(suggestReply({ ...brand, voice: "Formal" }, chat), /^Hello Lee\./)
  assert.equal(chat.reply, "")
  chat.body = "Both coffees were lukewarm."
  assert.match(suggestReply(brand, chat), /sorry/)
  chat.followUps.unshift({ body: "We’re checking.", direction: "outbound" })
  assert.match(suggestReply(brand, chat), /kind words/)
})

await test("keywords are whole phrases, multiple conditions intersect, and empty rules fail closed", () => {
  assert.ok(replyRuleError({ ...rule, keywords: " , !!" }))
  assert.ok(replyRuleError({ ...rule, reply: "  " }))
  assert.ok(replyRuleError({ ...rule, replyCondition: "Keyword" }))
  assert.equal(matchReplyRule(rule, "Overpriced", "Negative"), undefined)
  assert.equal(matchReplyRule(rule, "HOW MUCH?", "Question"), "Keywords")
  assert.equal(matchReplyRule({ ...rule, keywords: "", replyCondition: "Neutral" }, "Update", "Neutral"), "Sentiment")
  assert.equal(matchReplyRule({ ...rule, replyCondition: "Negative" }, "Price?", "Question"), undefined)
  assert.equal(
    matchReplyRule(
      { ...rule, replyCondition: "Keyword", replyKeyword: "paperback" },
      "Price for paperback?",
      "Question"
    ),
    "Keywords"
  )
  assert.equal(rulePreview(brand, { ...rule, auto: "off" }, "How much", "Lee", false), undefined)
  assert.equal(rulePreview(brand, { ...rule, reviewReplies: "off" }, "How much?", "Lee", true).review, true)
})

await test("matching proposals require approval by default and cannot replace drafts or answer DMs", () => {
  const { w, chat, post } = setup()
  chat.kind = "Direct message"
  assert.equal(applyReplyRule(w, chat, post, true), false)
  chat.kind = "Comment"
  chat.reply = "Private draft"
  assert.equal(applyReplyRule(w, chat, post, true), false)
  assert.equal(chat.reply, "Private draft")
  chat.reply = ""
  assert.ok(applyReplyRule(w, chat, post, true))
  assert.equal(chat.autoReply.state, "Review")
  assert.equal(chat.pendingReply, undefined)
  const original = structuredClone(chat)
  assert.ok(dismissReply(w, chat.id))
  assert.equal(chat.reply, "")
  assert.equal(validConversationChanges([original], [chat]), true)
  assert.equal(applyReplyRule(w, chat, post, true), false)
  assert.equal(validConversationChanges([original], [{ ...original, autoReply: undefined }]), false)
  assert.equal(validConversationChanges([original], [{ ...original, lastSequence: 19 }]), false)
  assert.equal(validConversationChanges([original], [{ ...original, accountId: "different" }]), false)
})

await test("a second message or policy change prevents unattended delivery, and failures can be retried once", () => {
  const { w, chat, post } = setup({ ...rule, reviewReplies: "off" })
  assert.ok(applyReplyRule(w, chat, post, true))
  assert.ok(canDeliverAutomatic(w, chat))
  assert.equal(receive(w, account, comment, chat.id), false)
  const pending = chat.pendingReply
  assert.equal(queueReply(w, chat.id, "Extra", false), false)
  w.preferences[brand.id + "Review suggested auto-replies"] = "yes"
  assert.equal(canDeliverAutomatic(w, chat), false)
  assert.ok(settleReply(chat, pending.id, false, new Date()))
  assert.equal(chat.autoReply.state, "Failed")
  const old = structuredClone(chat)
  assert.ok(queueReply(w, chat.id, "Approved by an editor", false))
  assert.ok(validConversationChanges([old], [chat]))
  assert.equal(chat.autoReply.state, "Approved")
  const retry = chat.pendingReply
  assert.ok(settleReply(chat, retry.id, true, new Date()))
  assert.equal(settleReply(chat, retry.id, true, new Date()), false)
  assert.equal(chat.followUps.length, 1)
  assert.equal(chat.autoReply.state, "Sent")

  const next = setup({ ...rule, reviewReplies: "off" })
  assert.ok(applyReplyRule(next.w, next.chat, next.post, true))
  assert.ok(receive(next.w, account, { ...comment, sequence: 2 }, next.chat.id))
  assert.equal(canDeliverAutomatic(next.w, next.chat), false)
})
