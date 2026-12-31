import assert from "node:assert/strict"
import { test } from "node:test"
import { publicationIssue } from "../src/application/immediate.ts"
import { replyToComment, approveBatch } from "../src/application/postTransitions.ts"
import { savePost } from "../src/application/savePost.ts"
import { paidResults, available, activate, changeAdvertising } from "../src/domain/advertising.ts"
import {
  approveInternally,
  nextReminder,
  reminderRecipients,
  reviewChangeError,
  requestReview
} from "../src/domain/approval.ts"
import { newStep, stepsError, stepDeadline, stepError } from "../src/domain/approvalSteps.ts"
import { clientCopy } from "../src/domain/clientCopy.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { paidMetrics } from "../src/domain/paidMetrics.ts"
import { newWorkspace, createPost } from "../src/domain/posts.ts"
import { captureResults, measurementPeriod } from "../src/domain/reportSnapshot.ts"

const now = new Date("2031-02-10T12:00:00.000Z")
const a = "sue@example.test"
const b = "ron@example.test"
const c = "jo@example.test"

function studio() {
  const data = emptyOrganization("Local studio")
  const workspace = newWorkspace("River")
  data.workspaces.push(workspace)
  const id = workspace.id
  const post = createPost("Text", id, "Saturday", "Opening at 10.")
  post.channels = ["LinkedIn"]
  data.posts.push(post)
  data.accounts.push({ id: "local", workspaceId: id, name: "River", platform: "LinkedIn", state: "Sample" })

  return { data, id, post }
}

await test("each editor votes once on the current step and only the affected steps restart", () => {
  const { data, id, post } = studio()

  const steps = [
    { ...newStep(1), scope: "Media", editors: a },
    { ...newStep(2), name: "Proof", scope: "Copy", editors: b + "," + c, rule: "Everyone" }
  ]

  const key = id + "approvalSteps"
  data.preferences[key] = JSON.stringify(steps)
  data.preferences[id + "Approval workflow"] = "In order"
  data.preferences[id + "When someone requests changes"] = "Restart at affected step"
  assert.ok(stepsError(JSON.stringify([{ ...steps[0], rule: "Two editors" }])))
  const start = requestReview(data, post, now)
  assert.deepEqual(reminderRecipients(start, data), [a])
  assert.equal(reviewChangeError(data, post, start, +now), "")
  data.posts = [start]
  assert.equal(approveBatch(data, [start], now), false)
  assert.equal(approveInternally(data, start, now, b), start)
  const first = approveInternally(data, start, now, a)
  assert.ok(reviewChangeError(data, start, first, +now, undefined, b))
  assert.equal(reviewChangeError(data, start, first, +now, undefined, a), "")
  assert.equal(savePost(data, first, false).reviewRound, start.reviewRound)
  const partial = approveInternally(data, first, now, b)
  assert.deepEqual(reminderRecipients(partial, data), [c])
  assert.equal(approveInternally(data, partial, now, b), partial)
  assert.ok(reviewChangeError(data, first, { ...partial, status: "Approved" }, +now, undefined, b))
  assert.ok(reviewChangeError(data, first, { ...partial, body: "Different" }, +now, undefined, b))
  const done = approveInternally(data, partial, now, c)
  assert.equal(done.status, "Approved")
  assert.equal(reviewChangeError(data, partial, done, +now, undefined, c), "")
  const returned = { ...done, status: "Changes requested" }
  const copy = requestReview(data, { ...returned, body: "New opening" }, now, false, returned)
  assert.deepEqual(
    copy.steps.map((s) => s.votes),
    [[a], []]
  )
  const media = requestReview(data, { ...returned, asset: "local-image" }, now, false, returned)
  assert.deepEqual(
    media.steps.map((s) => s.votes),
    [[], []]
  )
  data.preferences[key] = ""
  assert.deepEqual(reminderRecipients(partial, data), [c])
})

await test("a contributor resubmitting unchanged copy needs a fresh final vote while an editor can retain both", () => {
  const { data, id, post } = studio()
  const steps = [a, b].map((email, index) => ({ ...newStep(index + 1), scope: "Copy", editors: email }))
  data.preferences[id + "approvalSteps"] = JSON.stringify(steps)
  data.preferences[id + "Approval workflow"] = "In order"
  data.preferences[id + "When someone requests changes"] = "Restart at affected step"
  const first = requestReview(data, { ...post, format: "Social", asset: "original", clientReview: ["LinkedIn"] }, now)
  const approved = approveInternally(data, approveInternally(data, first, now, a), now, b)
  const returned = { ...approved, status: "Changes requested" }
  data.posts = [returned]

  const resubmit = (contributor) =>
    savePost(structuredClone(data), { ...returned, asset: "replacement", status: "In review" }, contributor)

  const contribution = resubmit(true)
  const editor = resubmit(false)

  const check = (next, access) =>
    reviewChangeError(data, returned, next, +now, { role: "Member", workspaceId: id, access }, c)

  assert.equal(contribution.status, "In review")
  assert.deepEqual(
    contribution.steps.map((step) => step.votes),
    [[a], []]
  )
  assert.deepEqual(reminderRecipients(contribution, data), [b])
  assert.equal(check(contribution, "Contributor"), "")
  assert.equal(approveInternally(data, contribution, now, b).status, "Approved")
  assert.equal(editor.status, "Approved")
  assert.deepEqual(editor.clientReview, ["LinkedIn"])
  assert.equal(check(editor, "Editor"), "")
  assert.ok(check(editor, "Contributor"))
  assert.ok(check({ ...editor, body: "Changed copy" }, "Editor"))
})

await test("immediate publishing checks the reviewed version, paused workspace, destinations and article blog", () => {
  const { data, id, post } = studio()
  const issue = (p) => publicationIssue(data, p, +now)
  assert.ok(issue(post))
  data.preferences[id + "Approval workflow"] = "Off"
  assert.equal(issue(post), "")
  assert.ok(issue({ ...post, channels: ["LinkedIn", "X"] }))
  data.accounts[0].state = "Disconnected"
  assert.ok(issue(post))
  data.accounts[0].state = "Connected"
  data.preferences["paused-" + id] = "yes"
  assert.ok(issue(post))
  data.preferences["paused-" + id] = "no"
  const approved = requestReview(data, post, now)
  data.posts = [approved]
  assert.equal(issue(approved), "")
  assert.ok(issue({ ...approved, body: "Edited" }))
  assert.ok(issue({ ...approved, clientReview: ["LinkedIn"] }))
  data.accounts[0].platform = "WordPress"
  const blog = { ...post, channels: ["WordPress"], format: "Article" }
  assert.ok(issue(blog))
  assert.equal(issue({ ...blog, variants: { blogId: "site", accountId: "local" } }), "")
})

await test("a reviewer can reply only inside an open, visible thread on this version", () => {
  const { post } = studio()
  post.reviewRound = "active"

  const thread = {
    at: now.toISOString(),
    private: false,
    text: "Why?",
    round: "active",
    revision: post.revision,
    channels: ["LinkedIn"]
  }

  const reply = (fields) =>
    replyToComment(
      { ...post, comments: [{ ...thread, ...fields }] },
      thread.at,
      "LinkedIn",
      "Client",
      "Good point",
      now,
      true
    )

  assert.ok(reply({}))

  for (const fields of [
    { round: "old" },
    { private: true },
    { resolved: { by: a } },
    { channels: ["X"] },
    { revision: 3 }
  ]) {
    assert.equal(reply(fields), false)
  }
})

await test("boost approval binds the version, respects the client cap and starts only on publication", async () => {
  const { post, id, data } = studio()
  const scope = { data, workspaceId: id, now: +now, name: a, version: async () => "hash" }

  const created = await changeAdvertising(
    { revision: 0, accounts: [], campaigns: [] },
    { action: "account", name: "Studio ads", limit: 5000, platform: "LinkedIn", paused: false },
    scope
  )

  const account = created.accounts[0]

  const plan = {
    action: "request",
    account: account.id,
    post: post.id,
    revision: 1,
    version: "hash",
    budget: 4500,
    days: 3,
    audience: "Local"
  }

  assert.ok((await changeAdvertising(created, { ...plan, budget: 5001 }, scope)).error)
  const book = await changeAdvertising(created, plan, scope)
  assert.equal(available(book, account.id, +now), 500)
  const approve = { action: "approve", id: book.campaigns[0].id }
  assert.ok((await changeAdvertising(book, approve, { ...scope, version: async () => "changed" })).error)
  assert.ok(
    (
      await changeAdvertising(book, approve, {
        ...scope,
        actor: { role: "Member", access: "Editor", workspaceId: id }
      })
    ).error
  )
  const ok = await changeAdvertising(book, approve, scope)
  const campaign = ok.campaigns[0]
  assert.equal(paidResults(campaign, +now).spend, 0)
  post.status = "Published"
  assert.equal(activate(ok, post, "LinkedIn", "hash", +now), true)
  assert.equal(activate(ok, post, "LinkedIn", "hash", +now), false)
  assert.equal(paidResults(campaign, +now).spend, 1500)
  const later = +now + 86400000
  const paused = await changeAdvertising(ok, { ...account, action: "account", paused: true }, { ...scope, now: later })
  assert.equal(paidResults(paused.campaigns[0], later + 100000000).spend, 3000)

  const cancelled = await changeAdvertising(
    paused,
    { action: "cancel", id: campaign.id },
    { ...scope, now: later + 100000000 }
  )

  assert.equal(available(cancelled, account.id, later + 100000000), 2000)
  assert.equal(paidResults(campaign, +now + 4 * 86400000).spend, 4500)
})

await test("role quorums, deadlines and exceptions apply only to matching labels and destinations", () => {
  const { data, id, post } = studio()

  const rules = [
    {
      ...newStep(1),
      role: "Editors",
      condition: "Channels",
      matches: ["LinkedIn"],
      rule: "At least",
      count: 2,
      hours: 4
    },
    { ...newStep(2), role: "Admins", condition: "Accounts", matches: ["local"], hours: 1 },
    { ...newStep(3), condition: "Labels", matches: ["Video"] }
  ]

  const key = id + "approvalSteps"
  data.preferences[key] = JSON.stringify(rules)
  assert.equal(stepsError(data.preferences[key]), "")
  assert.ok(stepsError(JSON.stringify([{ ...rules[0], count: 0 }])))
  const first = requestReview(data, post, now)
  assert.equal(first.steps.length, 2)
  assert.equal(nextReminder(first, data), +now + 4 * 3600000)
  const editor = { access: "Editor" }
  const admin = { access: "Admin" }
  assert.equal(approveInternally(data, first, now, a, admin), first)
  const once = approveInternally(data, first, now, a, editor)
  assert.deepEqual(reminderRecipients(once, data, [a, b]), [b])
  assert.equal(approveInternally(data, once, now, a, editor), once)
  const twice = approveInternally(data, once, new Date(+now + 1000), b, editor)
  assert.equal(stepDeadline(twice), +now + 3601000)
  assert.equal(approveInternally(data, twice, now, c, editor), twice)
  assert.equal(approveInternally(data, twice, now, c, admin).status, "Approved")

  const exception = requestReview(
    data,
    { ...post, skippedSteps: [0], reviewException: "Owner will check this copy." },
    now
  )

  assert.equal(exception.steps.length, 1)
  assert.ok(stepError(data, post, exception, editor))
  assert.equal(stepError(data, post, exception, admin), "")
  assert.ok(stepError(data, post, { ...exception, skippedSteps: [2] }, admin))
})

await test("pauses preserve billed days across months, paid clicks and cents reconcile and exports obey sections", async () => {
  const { post, id, data } = studio()
  post.status = "Published"
  post.date = "2031-01-28T12:00"
  const scope = { data, workspaceId: id, name: a, version: async () => "version", now: Date.parse("2031-01-31T18:00Z") }
  const account = { action: "account", name: "Gallery", platform: "LinkedIn", limit: 30000, paused: false }
  const created = await changeAdvertising({ revision: 0, accounts: [], campaigns: [] }, account, scope)
  const ad = created.accounts[0].id
  data.preferences[id + "Require approval for boosts"] = "no"

  const book = await changeAdvertising(
    created,
    {
      action: "request",
      account: ad,
      post: post.id,
      revision: 1,
      version: "version",
      budget: 1001,
      days: 3,
      audience: "Local"
    },
    scope
  )

  const paused = await changeAdvertising(
    book,
    { ...account, id: ad, paused: true },
    { ...scope, now: scope.now + 3600000 }
  )

  const resumed = await changeAdvertising(
    paused,
    { ...account, id: ad },
    { ...scope, now: Date.parse("2031-03-02T18:00Z") }
  )

  const end = Date.parse("2031-03-06T18:00Z")
  const rows = paidMetrics(data, id, resumed, end)
  assert.equal(rows.length, 2)
  assert.equal(
    rows.reduce((total, r) => total + r.clicks, 0),
    20
  )
  assert.deepEqual(measurementPeriod([post], rows, "February 2031").metrics, [])
  data.paidMetrics = rows
  const snapshot = captureResults(data, id, "March 2031", new Date(end).toISOString(), "January 2031")
  assert.equal(snapshot.paid.spendUsd, 6.68)
  assert.equal(snapshot.previous.paid.spendUsd, 3.33)
  assert.equal(snapshot.reach + snapshot.previous.reach, 2002)
  assert.equal(snapshot.priorPeriod, "January 2031")

  const report = {
    id: "report",
    workspaceId: id,
    sections: ["Reach", "Clicks"],
    period: "March 2031",
    title: "March",
    body: "",
    snapshot
  }

  const copy = clientCopy(data, report)
  assert.ok(copy.metrics[0].detail.includes("January 2031"))
  const paid = copy.groups.find((g) => g.title === "Boost spend")
  assert.ok(paid.rows.some((row) => row.label === "Paid link clicks" && row.value === "14"))
  data.preferences["boost-report"] = "off"
  assert.ok(!clientCopy(data, report).groups.some((group) => group.title === "Boost spend"))
})
