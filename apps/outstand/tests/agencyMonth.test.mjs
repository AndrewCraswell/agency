import assert from "node:assert/strict"
import { test } from "node:test"
import { background } from "../src/adapters/server/background.server.ts"
import { deliveryStore } from "../src/adapters/server/deliveryWorker.server.ts"
import { addDelivery } from "../src/adapters/server/enqueue.server.ts"
import { planMessages, reportMessage } from "../src/adapters/server/notifications.server.ts"
import { organizationRepository } from "../src/adapters/server/organizationRepository.server.ts"
import { applyResult } from "../src/adapters/server/scheduleEvents.server.ts"
import { sandboxPublisher } from "../src/adapters/server/simulatedPublishing.server.ts"
import { queueReply } from "../src/application/conversations.ts"
import { versionFor, hash } from "../src/application/deliveryPolicy.ts"
import { runDue } from "../src/application/dispatch.ts"
import { createReport, configureDelivery } from "../src/application/reportDrafts.ts"
import { commitFor } from "../src/application/resourceChanges.ts"
import { workspaceQueries } from "../src/application/workspaceQueries.ts"
import { project } from "../src/domain/access.ts"
import { approveInternally, channelVersion, requestReview } from "../src/domain/approval.ts"
import { newStep } from "../src/domain/approvalSteps.ts"
import { receive, settleReply } from "../src/domain/engagement.ts"
import { newWorkspace, createPost } from "../src/domain/posts.ts"
import { database } from "./database.mjs"

const org = "demo:month"
const dates = (day) => Date.UTC(2032, 5, day, 18)
const editors = ["art@example.test", "copy@example.test"]

function dayPost(w, workspaceId, now) {
  const title = "Daily update " + now.getUTCDate()
  const draft = createPost("Text", workspaceId, title, "New opening hours for " + title)
  draft.channels = ["Facebook"]
  draft.date = now.toISOString().slice(0, 16)
  let post = requestReview(w, draft, now)

  for (const email of editors) {
    assert.equal(post.status, "In review")
    post = approveInternally(w, post, now, email)
  }

  assert.equal(post.status, "Approved")

  return post
}

function conversation(w, account, at) {
  const thread = crypto.randomUUID()
  assert.ok(
    receive(
      w,
      account,
      {
        workspaceId: account.workspaceId,
        accountId: account.id,
        thread,
        sequence: 1,
        name: "Reader",
        kind: "Direct message",
        at: at.toISOString(),
        body: "Are you open on Sundays?"
      },
      thread
    )
  )
  assert.ok(queueReply(w, thread, "Yes, from noon.", true))
  const chat = w.conversations.find((c) => c.id === thread)
  assert.ok(settleReply(chat, chat.pendingReply.id, true, at))
  assert.equal(chat.state, "Done")
}

async function publish(db, sql, post, account, now, fail) {
  const id = crypto.randomUUID()
  const workspaceId = post.workspaceId
  sql
    .prepare("INSERT INTO publications(organization_id,workspace_id,id,actor,created,post) VALUES(?,?,?,'sample',?,?)")
    .run(org, workspaceId, id, +now, post.id)

  const { row, statements } = addDelivery(
    db,
    org,
    "sample",
    id,
    post.id,
    workspaceId,
    await versionFor(post, account),
    "Facebook",
    channelVersion(post, "Facebook"),
    +now,
    +now
  )

  db.batch(statements)

  if (fail) {
    sql.prepare("INSERT INTO delivery_faults VALUES(?,?,?)").run(org, row.id, "retry")
  }

  const event = { delivery: row.id, post: post.id, workspaceId }
  const state = () => sql.prepare("SELECT state FROM deliveries WHERE id=?").get(row.id).state
  await runDue(deliveryStore(db), sandboxPublisher(db), () => now)

  if (fail) {
    assert.equal(state(), "failed")
    db.batch(await applyResult(db, org, event, now))
    await background(db, () => +now + 60000)
  }

  assert.equal(state(), "published")
  db.batch(await applyResult(db, org, event, now))
}

async function promote(sql, post, now) {
  const ad = { id: "ad", name: "Local", limit: 50000, platform: "Facebook", paused: false }

  const campaign = {
    account: ad.id,
    post: post.id,
    revision: post.revision,
    budget: 3000,
    days: 3,
    audience: "Local",
    id: crypto.randomUUID(),
    title: post.title,
    version: await hash(channelVersion(post, "Facebook")),
    requestedBy: editors[0],
    approvedBy: editors[1],
    requestedAt: +now,
    elapsed: 0
  }

  sql
    .prepare("INSERT INTO promotions VALUES(?,?,1,?)")
    .run(org, post.workspaceId, JSON.stringify({ revision: 1, accounts: [ad], campaigns: [campaign] }))
}

await test("a month at a two-client agency goes from team approvals to receipts, conversations and isolated monthly reports", async (t) => {
  const { db, sql } = database()
  t.after(() => sql.close())
  t.mock.timers.enable({ apis: ["Date"], now: dates(1) })
  const repo = organizationRepository(db, org)
  const open = () => repo.open("Agency", false)

  async function save(state, doc) {
    assert.ok(await repo.commit(commitFor(state, doc)))
  }

  const initial = await open()
  const w = structuredClone(initial.document)
  const clients = [newWorkspace("Gallery"), newWorkspace("Bakery")]

  for (const client of clients) {
    w.workspaces.push(client)
    w.preferences[client.id + "approvalSteps"] = JSON.stringify([
      { ...newStep(1), rule: "Everyone", editors: editors.join(",") }
    ])
    w.preferences[client.id + "Show results to reviewers"] = "yes"
    w.accounts.push({
      id: crypto.randomUUID(),
      platform: "Facebook",
      workspaceId: client.id,
      name: client.name,
      state: "Connected"
    })
  }

  await save(initial, w)

  for (let day = 1; day <= 30; day++) {
    t.mock.timers.setTime(dates(day))
    const now = new Date()
    const state = await open()
    const data = structuredClone(state.document)
    const account = data.accounts[day % 2]
    const post = dayPost(data, account.workspaceId, now)
    data.posts.push(post)

    if (day % 5 === 0) {
      conversation(data, account, now)
    }

    await save(state, data)

    if (day === 3) {
      await promote(sql, post, now)
    }

    await publish(db, sql, post, account, now, day === 8 || day === 23)
    const published = await open()
    assert.equal(published.document.posts.find((p) => p.id === post.id).status, "Published")
    const measured = structuredClone(published.document)
    measured.metrics.push({
      id: crypto.randomUUID(),
      workspaceId: post.workspaceId,
      channel: "Facebook",
      post: post.id,
      boost: null,
      reach: 100,
      clicks: 4,
      engagements: 10,
      followers: 50,
      source: "account",
      dailyReach: { [now.toISOString().slice(0, 10)]: 100 }
    })
    await save(published, measured)
  }

  t.mock.timers.setTime(dates(31))
  const now = new Date()
  const state = await open()
  assert.equal(sql.prepare("SELECT count(*) n FROM simulated_receipts").get().n, 30)
  assert.equal(sql.prepare("SELECT count(*) n FROM delivery_attempts").get().n, 32)
  assert.equal(state.document.conversations.length, 6)
  const data = structuredClone(state.document)
  const promoted = data.paidMetrics[0].workspaceId

  for (const { id: workspaceId, name } of clients) {
    const rows = workspaceQueries(data, workspaceId).metrics
    assert.equal(rows.length, workspaceId === promoted ? 16 : 15)
    assert.ok(
      createReport(
        data,
        {
          workspaceId,
          title: name + " in June",
          period: "June 2032",
          parts: {},
          options: { layout: "Visual", sections: ["Reach", "Clicks"], deliveryNotes: true, boost: true }
        },
        now
      )
    )
    const report = data.reports[0]
    assert.equal(report.snapshot.delivery.published, 15)
    assert.equal(report.snapshot.reach, workspaceId === promoted ? 7500 : 1500)
    assert.equal(report.snapshot.followers, 50)
    assert.ok(
      configureDelivery(data, report.id, {
        recipient: name.toLowerCase() + "@example.test",
        review: false,
        repeat: false,
        pdf: false,
        date: "2032-07-01",
        schedule: ""
      })
    )
  }

  await save(state, data)
  db.batch(await planMessages(db, org, data, now))
  const jobs = sql.prepare("SELECT payload FROM outbox WHERE topic='report.send'").all()
  assert.equal(jobs.length, 2)

  for (const job of jobs) {
    db.batch(await reportMessage(db, org, job.payload, now))
  }

  const final = await open()

  for (const { id: workspaceId } of clients) {
    const view = project(
      final.document,
      { role: "Member", access: "Reviewer", workspaceId, user: "reviewer" },
      "Reviewer"
    )

    assert.equal(view.reports.length, 1)
    const [report] = view.reports
    assert.equal(report.recipient, "")
    assert.equal(report.snapshot, undefined)
    assert.equal(
      report.clientCopy.groups.some((g) => g.title === "Boost spend"),
      workspaceId === promoted
    )
    assert.equal(
      report.clientChart.dailyReach.reduce((a, b) => a + b, 0),
      workspaceId === promoted ? 7500 : 1500
    )
  }
})
