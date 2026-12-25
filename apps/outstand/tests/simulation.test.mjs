import assert from "node:assert/strict"
import { test } from "node:test"
import { drain, enqueue, replay } from "../src/adapters/server/outbox.server.ts"
import { queueReply } from "../src/application/conversations.ts"
import { versionFor } from "../src/application/deliveryPolicy.ts"
import { resourcePatch } from "../src/application/resourcePatch.ts"
import { approveInternally, requestReview } from "../src/domain/approval.ts"
import { createPost } from "../src/domain/posts.ts"
import { database } from "./database.mjs"
import { agency } from "./lifecycleSandbox.mjs"
import { sandbox as origin } from "./view.mjs"

const base = "/api/"

await test("one local portal, mailbox, partial authorization, health changes, reconnect and revocation across agencies", async () => {
  const { call, root, workspaceId } = await agency()
  const other = await agency()
  const path = root + "/workspaces/" + workspaceId + "/connection-requests"

  const created = await call(
    path,
    "POST",
    { platforms: ["instagram", "googlebusiness"] },
    { "Idempotency-Key": crypto.randomUUID() },
    201
  )

  const { id, portalUrl } = created.data
  const token = new URL(portalUrl).hash.slice(1)
  assert.equal(new URL(portalUrl).origin, origin)
  const link = "connections?workspaceId=" + workspaceId
  assert.equal((await call(link)).data.invites[0].id, id)
  const scope = { workspaceId, invite: id, timeZone: "UTC" }
  const preview = await call("connection-email", "POST", { action: "preview", ...scope })
  assert.equal(preview.data.unavailable, undefined)
  await call("connection-email", "POST", {
    action: "send",
    ...scope,
    recipient: "review@example.test",
    version: preview.data.version
  })
  assert.equal((await call("local/mail")).data.messages.length, 1)
  assert.equal((await other.call("local/mail")).data.messages.length, 0)
  const portal = async () => (await call("connect", "POST", { token })).data.steps

  const grant = async (step, status = 204) =>
    call("local/authorizations", "POST", { step: step.url.split("/").at(-1) }, {}, status)

  const pending = await portal()
  assert.equal(pending.length, 2)
  const initial = await call("organization")
  await grant(pending[0])
  const linked = await call("organization", "GET", undefined, { "If-None-Match": initial.tag })
  assert.notEqual(linked.tag, initial.tag)
  assert.equal(linked.data.document.accounts.length, 1)
  await call("organization", "GET", undefined, { "If-None-Match": linked.tag }, 304)
  assert.deepEqual(
    (await portal()).map((s) => s.connected),
    [true, false]
  )
  await grant(pending[0], 409)
  await grant(pending[1])
  assert.ok((await portal()).every((s) => s.connected))
  const accounts = (await call(root + "/accounts")).data.items
  assert.equal(accounts.length, 2)
  const accountId = accounts[0].id
  assert.equal((await other.call(other.root + "/accounts")).data.items.length, 0)
  const event = { topic: "health", accountId, state: "disconnected", sequence: 2 }
  const submit = async (payload) => (await call("local/events", "POST", payload, {}, 202)).data.id
  const key = await submit(event)
  assert.equal(await submit(event), key)
  await call("local/events", "POST", { ...event, state: "connected" }, {}, 409)
  const tick = () => call("local/delivery-runs", "POST")
  await tick()
  await submit({ ...event, sequence: 1, state: "connected" })
  await tick()
  assert.equal((await call(root + "/accounts/" + accountId)).data.state, "Reconnect")
  const platform = accounts[0].platform === "Instagram" ? "instagram" : "googlebusiness"
  await call(link, "POST", { action: "connect", platform, account: accountId })
  assert.equal((await call(link)).data.accounts.find((a) => a.id === accountId).state, "Connected")
  await submit({ topic: "billing", plan: "Pro", sequence: 1, result: "paid" })
  await tick()
  assert.equal((await call("organization")).data.document.preferences.plan, "Pro")
  await submit({ topic: "billing", plan: "Starter", sequence: 2, result: "declined" })
  await tick()
  assert.equal((await call("organization")).data.document.preferences.plan, "Pro")
  const desktop = await call(link, "POST", { action: "invite", platforms: ["linkedin"] })
  const invite = desktop.data.invite
  assert.equal((await call(path)).data.items.length, 2)
  await call(root + "/connection-requests/" + invite.id, "DELETE", undefined, {}, 204)

  const revoked = await fetch(origin + base + "connect", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ token: new URL(invite.inviteUrl).hash.slice(1) })
  })

  assert.equal(revoked.ok, false)
})

await test("a confirmed platform post receives its own comments and a queued direct reply gets one receipt", async () => {
  const { call, root, workspaceId } = await agency()
  const tick = () => call("local/delivery-runs", "POST")
  const link = "connections?workspaceId=" + workspaceId
  await call(link, "POST", { action: "connect", platform: "facebook" })
  const [account] = (await call(link)).data.accounts
  const accountId = account.id
  const draft = createPost("Text", workspaceId, "Opening day", "We open at ten.")
  draft.channels = ["Facebook"]
  draft.variants["firstComment-Facebook"] = "Find us by the park."
  const org = (await call("organization")).data.document
  const post = approveInternally(org, requestReview(org, draft, new Date()), new Date())
  await call(root + "/posts", "PATCH", { prepend: [post] }, { "If-Match": '"1"' })
  await call(
    root + "/publications",
    "POST",
    { postId: post.id, targets: [await versionFor(post, account)] },
    { "Idempotency-Key": crypto.randomUUID() },
    201
  )
  await tick()
  await tick()
  const [delivery] = (await call("local/deliveries?post=" + post.id)).data.deliveries
  assert.equal(delivery.state, "published")
  assert.equal(delivery.request.body.platforms[0].platformOptions.firstComment, "Find us by the park.")
  assert.equal(delivery.request.body.platforms[0].accountId, accountId)
  assert.equal(delivery.request.body.mediaItems, undefined)
  const platform = "facebook"
  const at = "2025-02-01T00:00:00Z"

  const comment = {
    id: accountId + ":" + delivery.platformPostId + ":c1",
    from: { name: "Sam" },
    createdTime: at,
    platform,
    message: "Saturday too?"
  }

  const data = { workspaceId, accountId, post: post.id, comments: [comment] }
  await call("local/inbox", "POST", { ...data, comments: [{ ...comment, id: "another:post:comment" }] }, {}, 422)
  await call("local/inbox", "POST", data, {}, 202)

  const message = {
    id: "m1",
    conversationId: "thread",
    accountId,
    platform,
    direction: "incoming",
    createdAt: at,
    message: "Do you deliver?"
  }

  const page = {
    workspaceId,
    accountId,
    conversations: [
      {
        id: "thread",
        accountId,
        platform,
        participantName: "Kim",
        messages: [
          { ...message, id: "other", accountId: "unknown" },
          message,
          { ...message, id: "m2", message: "To the school?" }
        ]
      }
    ]
  }

  assert.equal((await call("local/inbox", "POST", page, {}, 202)).data.accepted, 2)
  page.conversations[0].messages.reverse()
  assert.equal((await call("local/inbox", "POST", page, {}, 202)).data.accepted, 0)
  await tick()
  const { document, revision } = (await call("organization")).data
  assert.equal(document.conversations.length, 2)
  assert.equal(document.conversations.find((c) => c.post === post.id).body, "Saturday too?")
  const chat = document.conversations.find((c) => c.kind === "Direct message")
  assert.equal(chat.body, "Do you deliver?")
  assert.deepEqual(
    chat.followUps.map((row) => row.body),
    ["To the school?"]
  )
  assert.ok(queueReply(document, chat.id, "Yes, every weekday.", true))
  const patch = resourcePatch({ since: revision, changes: [{ kind: "conversations", id: chat.id, value: chat }] })
  await call(root + patch.suffix, "PATCH", patch.body, patch.headers)
  await tick()
  await tick()
  assert.deepEqual(
    (await call("local/replies")).data.receipts.map((r) => r.thread),
    [chat.id]
  )
})

await test("inbox rules hold suggested replies for review and deliver a matching fixed reply once", async () => {
  const { call, root, workspaceId } = await agency()
  const link = "connections?workspaceId=" + workspaceId
  await call(link, "POST", { action: "connect", platform: "linkedin" })
  const accountId = (await call(link)).data.accounts[0].id
  const tick = () => call("local/delivery-runs", "POST")
  const post = createPost("Text", workspaceId, "Book launch", "New releases")
  post.channels = ["LinkedIn"]
  post.status = "Published"
  post.date = "2025-01-01T12:00"
  post.variants = {
    auto: "on",
    keywords: "cost, price",
    replyCondition: "Question",
    replyType: "Suggested reply",
    reply: "The book is $20.",
    reviewReplies: "off"
  }

  const fixed = {
    ...post,
    id: crypto.randomUUID(),
    title: "Fixed",
    variants: { auto: "on", replyCondition: "Positive", reply: "Glad you liked it!", reviewReplies: "off" }
  }

  await call(root + "/posts", "PATCH", { prepend: [post, fixed] }, { "If-Match": '"1"' })
  await call(
    root + "/preferences",
    "PATCH",
    { [workspaceId + "Review suggested auto-replies"]: "yes" },
    { "If-Match": '"2"' }
  )

  const event = {
    topic: "message",
    accountId,
    workspaceId,
    thread: "review",
    post: post.id,
    name: "Lee",
    kind: "Comment",
    body: "Price?",
    sequence: 1,
    at: "2025-02-01T00:00:00Z"
  }

  const send = (payload) => call("local/events", "POST", payload, {}, 202)
  const match = { ...event, thread: "automatic", post: fixed.id, body: "Fantastic!" }
  await call("local/events", "POST", { ...event, importedBy: "someone" }, {}, 422)
  await send(event)
  await send(match)
  await send(match)
  await send({ ...match, thread: "neutral", body: "See you Monday." })
  await tick()
  await tick()
  const { document, revision } = (await call("organization")).data
  const chat = document.conversations.find((c) => c.post === post.id)
  assert.equal(chat.autoReply.state, "Review")
  assert.equal(chat.autoReply.matched, "Keywords and sentiment")
  assert.match(chat.reply, /Lee.*\$20/)
  assert.equal(chat.pendingReply, undefined)
  const automatic = document.conversations.find((c) => c.body === match.body)
  assert.equal(automatic.followUps.length, 1)
  assert.equal(automatic.followUps[0].body, fixed.variants.reply)
  assert.equal(document.conversations.find((c) => c.sentiment === "Neutral").reply, "")
  assert.equal((await call("local/replies")).data.receipts.length, 1)

  const save = async (value, status) => {
    const patch = resourcePatch({ since: revision, changes: [{ kind: "conversations", id: chat.id, value }] })
    await call(root + patch.suffix, "PATCH", patch.body, patch.headers, status)
  }

  await save({ ...chat, autoReply: { ...chat.autoReply, state: "Sent" } }, 403)
  assert.ok(queueReply(document, chat.id, chat.reply, false))
  await save(chat, 200)
  await tick()
  await send(event)
  await tick()
  const final = (await call("organization")).data.document
  assert.equal(final.conversations.find((c) => c.id === chat.id).autoReply.state, "Sent")
  assert.equal((await call("local/replies")).data.receipts.length, 2)
  assert.ok(
    final.audit.some((item) => item.detail.includes("approved a suggested reply") && item.actor === "Local agency")
  )
})

await test("local messages, replies and account measurements stay in the signed-in workspace", async () => {
  const { call, root, workspaceId } = await agency()
  const link = "connections?workspaceId=" + workspaceId
  await call(link, "POST", { action: "connect", platform: "linkedin" })
  const accountId = (await call(link)).data.accounts[0].id
  const tick = () => call("local/delivery-runs", "POST")
  const post = createPost("Text", workspaceId, "Sent locally", "Local text")
  post.channels = ["LinkedIn"]
  post.status = "Published"
  post.date = "2025-01-01T12:00"
  await call(root + "/posts", "PATCH", { prepend: [post] }, { "If-Match": '"1"' })

  const event = {
    topic: "message",
    accountId,
    workspaceId,
    thread: "local",
    post: post.id,
    name: "Reader",
    kind: "Comment",
    body: "Thank you!",
    sequence: 2,
    at: "2025-02-01T00:00:00Z"
  }

  const send = async (payload) => (await call("local/events", "POST", payload, {}, 202)).data.id
  await call("local/events", "POST", { ...event, kind: "Direct message" }, {}, 422)
  await call("local/events", "POST", { ...event, workspaceId: "another" }, {}, 422)
  await call("local/events", "POST", { ...event, post: crypto.randomUUID() }, {}, 422)
  assert.equal(await send(event), await send(event))
  await tick()
  await send({ ...event, sequence: 1, body: "Old comment" })
  await tick()
  const { document, revision } = (await call("organization")).data
  assert.equal(document.conversations.length, 1)
  const chat = document.conversations[0]
  assert.equal(chat.body, event.body)
  assert.ok(queueReply(document, chat.id, "Thanks for reading.", true))
  const patch = resourcePatch({ since: revision, changes: [{ kind: "conversations", id: chat.id, value: chat }] })
  await call(root + patch.suffix, "PATCH", patch.body, patch.headers)
  await tick()
  const answer = (await call("organization")).data.document.conversations[0]
  assert.equal(answer.state, "Done")
  assert.equal(answer.followUps.length, 1)
  assert.equal(answer.followUps[0].body, "Thanks for reading.")
  const receipts = (await call("local/replies")).data.receipts
  assert.equal(receipts.length, 1)
  assert.equal(receipts[0].thread, chat.id)
  assert.equal(receipts[0].remoteId, "reply-" + chat.pendingReply.id)

  const row = {
    topic: "metrics",
    workspaceId,
    post: post.id,
    accountId,
    channel: "LinkedIn",
    dailyReach: { "2025-01-01": 120 },
    observedAt: "2025-02-01T00:00:00Z",
    engagements: 10,
    followers: 4,
    clicks: 2
  }

  await call("local/events", "POST", { ...row, post: crypto.randomUUID() }, {}, 422)
  assert.equal(await send(row), await send(row))
  await tick()
  await send({ ...row, observedAt: "2025-01-31T00:00:00Z", engagements: 5 })
  await tick()
  assert.equal((await call("local/observations")).data.rows.length, 2)
  const metrics = (await call("organization")).data.document.metrics
  assert.equal(metrics.length, 1)
  assert.equal(metrics[0].engagements, 10)
})

await test("signed in schedules pin a workspace instant, protect edits and release cancelled slots", async () => {
  const { root, call, workspaceId } = await agency()
  const account = "connections?workspaceId=" + workspaceId
  await call(account, "POST", { action: "connect", platform: "linkedin" })
  assert.equal((await call(account)).data.accounts.length, 1)
  const draft = createPost("Text", workspaceId, "Clock test", "Local text")
  draft.channels = ["LinkedIn"]
  const org = (await call("organization")).data.document
  await call(root + "/posts", "PATCH", { prepend: [{ ...draft, status: "Approved" }] }, { "If-Match": '"1"' }, 400)
  const post = approveInternally(org, requestReview(org, draft, new Date()), new Date())
  post.status = "Scheduled"
  post.date = "2090-01-01T10:00"
  await call(
    root,
    "PATCH",
    { preferences: { [workspaceId + "Scheduling time zone"]: "America/New_York" }, posts: { prepend: [post] } },
    { "If-Match": '"1"' }
  )
  const pubs = root + "/publications"
  const list = (await call(pubs + "?workspaceId=" + workspaceId)).data.items
  assert.equal(list.length, 1)
  const path = pubs + "/" + list[0].id
  const initial = await call(path)
  const delivery = initial.data.deliveries[0]
  assert.equal(delivery.dueAt, "2090-01-01T15:00:00.000Z")
  assert.equal((await call(delivery.attempts.slice(base.length))).data.items.length, 1)
  assert.equal((await call(delivery.latestAttempt.slice(base.length))).data.state, "pending")
  await call(path, "DELETE", undefined, {}, 428)
  const headers = { "If-Match": initial.tag, "Content-Type": "application/merge-patch+json" }
  await call(path, "PATCH", { zone: "America/New_York", localTime: "2090-02-30T10:00" }, headers, 422)
  await call(path, "PATCH", { zone: "America/New_York", localTime: "2090-07-01T10:00" }, headers, 204)
  assert.equal((await call("organization")).data.document.posts[0].date, "2090-07-01T10:00")
  const moved = await call(path)
  assert.equal(moved.data.deliveries[0].dueAt, "2090-07-01T14:00:00.000Z")
  await call(path, "DELETE", undefined, headers, 412)
  await call(path, "DELETE", undefined, { "If-Match": moved.tag }, 204)
  assert.equal((await call("organization")).data.document.posts[0].status, "Approved")
  assert.equal((await call(path)).data.deliveries[0].state, "cancelled")
  assert.equal((await call(root + "/reservation-batches/" + list[0].id)).data.reservations.length, 0)
})

await test("lease races, failures and dead-letter replay commit each event once", async (t) => {
  const { db, sql } = database()
  t.after(() => sql.close())
  sql.exec("INSERT INTO organizations VALUES('org',0,'','{}')")
  let now = Date.now()
  const clock = () => now
  const run = (effect) => drain(db, effect, clock)
  const add = (id) => enqueue(db, "org", "test", { id }, id, now).run()
  await add("one")
  await add("one")
  await run(async () => {
    now += 61000
    assert.equal(await run(async () => []), 1)

    return []
  })
  assert.equal(sql.prepare("select count(*) n from simulated_events").get().n, 1)
  await add("two")

  for (let i = 0; i < 5; i++) {
    await run(async () => {
      throw new Error("Temporary")
    })
    now += 60000
  }

  assert.equal(sql.prepare("select state from outbox where id='two'").get().state, "dead")
  assert.equal(await replay(db, "org", "two"), true)
  assert.equal(await run(async () => []), 1)
  assert.equal(sql.prepare("select count(*) n from simulated_events").get().n, 2)
})
