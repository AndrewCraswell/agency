import assert from "node:assert/strict"
import { test } from "node:test"
import { publicationIssue } from "../src/application/immediate.ts"
import { replyToComment, approveBatch } from "../src/application/postTransitions.ts"
import { savePost } from "../src/application/savePost.ts"
import { paidResults, available, activate, changeAdvertising } from "../src/domain/advertising.ts"
import { approveInternally, reminderRecipients, reviewChangeError, requestReview } from "../src/domain/approval.ts"
import { newStep, stepsError } from "../src/domain/approvalSteps.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { newWorkspace, createPost } from "../src/domain/posts.ts"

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
