import assert from "node:assert/strict"
import { test } from "node:test"
import { planMessages, reportMessage } from "../src/adapters/server/notifications.server.ts"
import { aggregateObservations } from "../src/adapters/server/observations.server.ts"
import { organizationRepository } from "../src/adapters/server/organizationRepository.server.ts"
import { addSampleReport } from "../src/adapters/server/sampleReport.server.ts"
import { queueReply } from "../src/application/conversations.ts"
import { OrganizationSession } from "../src/application/organizationSession.ts"
import { scheduledDigests, reportDue } from "../src/application/recipients.ts"
import { reviewChannels } from "../src/domain/approval.ts"
import { receive, settleReply } from "../src/domain/engagement.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { newWorkspace, createPost, destinationContent } from "../src/domain/posts.ts"
import { database } from "./database.mjs"

await test("a due report saves one PDF per recipient and retries preserve the same delivery", async (t) => {
  const { db, sql } = database()
  t.after(() => sql.close())
  const org = "test"
  const now = new Date("2026-07-08T16:00:00Z")
  const w = emptyOrganization("Local")
  w.workspaces = [newWorkspace("Local")]
  addSampleReport(w)
  const row = w.reports[0]
  delete row.sentAt
  row.delivery = "2026-07-08"
  row.recipient = "recipient@example.test, owner@example.test, Recipient@example.test"
  w.preferences["reviewDelivery-" + row.id] = "off"
  sql.prepare("INSERT INTO organizations VALUES(?,0,'',?)").run(
    org,
    JSON.stringify({
      name: w.name,
      displayName: w.displayName,
      selected: w.selected,
      preferences: w.preferences,
      events: []
    })
  )
  sql.prepare("INSERT INTO workspaces VALUES(?,?,0,?)").run(org, row.workspaceId, JSON.stringify(w.workspaces[0]))
  sql.prepare("INSERT INTO reports VALUES(?,?,0,?)").run(org, row.id, JSON.stringify(row))
  db.batch(await planMessages(db, org, w, now))
  db.batch(await planMessages(db, org, w, now))
  const queue = sql.prepare("SELECT payload FROM outbox WHERE topic='report.send'").all()
  assert.equal(queue.length, 1)
  await assert.rejects(
    reportMessage(db, org, queue[0].payload, now, async () => {
      throw new Error("Renderer offline")
    }),
    /Renderer offline/
  )
  assert.equal(sql.prepare("SELECT * FROM mailbox").all().length, 0)
  const pdf = Buffer.from("%PDF-1.7\\n" + row.title).toString("base64")
  db.batch(
    await reportMessage(db, org, queue[0].payload, now, async (copy) => {
      assert.equal(copy.title, row.title)
      assert.equal(JSON.stringify(copy).includes("recipient@example.test"), false)

      return pdf
    })
  )
  const snapshot = await organizationRepository(db, org).open("", false)
  assert.equal(snapshot.document.reports[0].sentAt, "2026-07-08")
  assert.deepEqual(await reportMessage(db, org, queue[0].payload, now), [])
  const mail = sql.prepare("SELECT * FROM mailbox").all()
  assert.deepEqual(
    mail.map((item) => item.recipient).sort((a, b) => a.localeCompare(b)),
    ["owner@example.test", "recipient@example.test"]
  )
  assert.deepEqual(
    mail.map((item) => item.attachment),
    [pdf, pdf]
  )
})

await test("a reply in flight cannot resolve a newer message or overwrite another draft", () => {
  const w = emptyOrganization("Local")
  const account = { id: "a", workspaceId: "w", platform: "Instagram", state: "Connected" }

  const message = {
    workspaceId: "w",
    accountId: "a",
    name: "Reader",
    thread: "chat",
    sequence: 1,
    kind: "Direct message",
    at: "2026-03-21T14:00:00Z",
    body: "When do you open?"
  }

  assert.equal(receive(w, account, message, "thread"), true)
  assert.equal(queueReply(w, "thread", "At noon", true), true)
  const chat = w.conversations[0]
  const id = chat.pendingReply.id
  assert.equal(receive(w, account, { ...message, sequence: 2, body: "And on Sundays?" }, "thread"), true)
  chat.reply = "Checking the weekend schedule."
  assert.equal(settleReply(chat, id, true, new Date()), true)
  assert.equal(settleReply(chat, id, true, new Date()), false)
  assert.equal(chat.state, "Open")
  assert.equal(chat.followUps.length, 2)
  assert.equal(chat.reply, "Checking the weekend schedule.")
  assert.equal(queueReply(w, "thread", chat.reply, true), true)
  assert.equal(settleReply(chat, chat.pendingReply.id, false, new Date()), true)
  assert.equal(chat.pendingReply.state, "Failed")
  assert.equal(chat.followUps.length, 2)
})

await test("report schedules respect review, time zone, recipient and prior delivery", () => {
  const w = emptyOrganization("Local")
  const row = { id: "r", workspaceId: "client", delivery: "2026-04-06", recipient: "local@example.test", snapshot: {} }
  const now = new Date("2026-04-06T16:00:00Z")
  assert.equal(reportDue(w, row, now), false)
  w.preferences["reviewDelivery-r"] = "off"
  assert.equal(reportDue(w, row, new Date(now.getTime() - 1)), false)
  assert.equal(reportDue(w, row, now), true)
  assert.equal(reportDue(w, { ...row, recipient: "invalid" }, now), false)
  assert.equal(reportDue(w, { ...row, sentAt: row.delivery }, now), false)
})

await test("weekly digests include only enabled workspace events on Monday", () => {
  const w = emptyOrganization("Local")
  const workspace = newWorkspace("Local")
  w.workspaces = [workspace]
  const now = new Date("2026-04-06T16:00:00Z")

  const event = {
    workspaceId: workspace.id,
    actor: "Team",
    at: now.toISOString(),
    event: "Publishing results",
    detail: "published"
  }

  w.audit = [event, { ...event, event: "Approval requests", detail: "invited" }, { ...event, workspaceId: "another" }]
  w.preferences.digest = "Weekly digest"
  assert.deepEqual(scheduledDigests(w, now), [])
  w.preferences["notify-" + workspace.id + "Publishing resultsEmail"] = "yes"
  assert.equal(scheduledDigests(w, now)[0].content, "Team published")
  assert.deepEqual(scheduledDigests(w, new Date("2026-04-07T16:00:00Z")), [])
})

await test("only the latest observation per account contributes to a channel", () => {
  const shared = {
    accountId: "a",
    workspaceId: "w",
    post: "p",
    channel: "LinkedIn",
    dailyReach: { "2025-01-01": 120 },
    observedAt: "2025-02-01T00:00:00Z",
    engagements: 10,
    followers: 4,
    clicks: 2
  }

  const result = aggregateObservations([
    shared,
    { ...shared, accountId: "b" },
    { ...shared, observedAt: "2025-01-01T00:00:00Z", engagements: 9 }
  ])

  assert.equal(result.engagements, 20)
  assert.equal(result.dailyReach["2025-01-01"], 240)
  assert.equal(result.impressions, undefined)
})

await test("approval and destination text follow the selected account and variant", () => {
  const w = emptyOrganization("Local")
  const post = createPost("Text", "client", "Local", "Default")
  post.channels = ["LinkedIn", "X"]
  post.variants.X = "Short"
  w.accounts = [
    { id: "a", workspaceId: "client", platform: "X" },
    { id: "b", workspaceId: "client", platform: "LinkedIn" }
  ]
  w.preferences["clientApplies to"] = "Selected accounts"
  w.preferences["clientapprovalAccount-a"] = "yes"
  assert.deepEqual(reviewChannels(w, post), ["X"])
  assert.equal(destinationContent(post, "X").text, "Short")
  assert.equal(destinationContent(post, "LinkedIn").text, "Default")
})

await test("background refresh never overwrites local edits or changes tenants", async () => {
  const document = emptyOrganization("Local")

  const state = {
    session: { user: "member", organizationId: "agency", workspaceId: "w" },
    demo: false,
    document,
    revision: 1
  }

  let source = state

  const session = new OrganizationSession({
    open: async () => source,
    commit: async () => ({ revision: 4, alerts: [], audit: [] })
  })

  const { signal } = new AbortController()
  await session.open(signal)
  source = { ...state, revision: 2, document: { ...document, name: "Updated" } }
  await session.refresh(signal)
  assert.equal(session.snapshot().data.name, "Updated")
  source = { ...state, revision: 3, session: { ...state.session, organizationId: "another" } }
  await session.refresh(signal)
  assert.equal(session.snapshot().version, 2)
  source = { ...state, revision: 3 }
  const refresh = session.refresh(signal)
  session.change((w) => {
    w.name = "Edited"
  })
  await refresh
  await session.flush()
  assert.equal(session.snapshot().data.name, "Edited")
})
