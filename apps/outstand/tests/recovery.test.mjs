import assert from "node:assert/strict"
import { test } from "node:test"
import { commandRoutes } from "../src/adapters/server/commandRoutes.server.ts"
import { addDelivery } from "../src/adapters/server/enqueue.server.ts"
import { eligibleToSend, versionFor } from "../src/application/deliveryPolicy.ts"
import { createCorrection, recoveryTargets } from "../src/application/deliveryRecovery.ts"
import { channelVersion } from "../src/domain/approval.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"
import { database } from "./database.mjs"

function setup(channel, format = "Text") {
  const view = emptyOrganization("Local")
  const workspace = newWorkspace("Local")
  const account = { id: "destination", platform: channel, workspaceId: workspace.id, name: "Local", state: "Sample" }
  const post = createPost(format, workspace.id, "Title", "Shared caption")
  const job = { id: "job", attempt: "attempt", accountId: account.id }
  post.status = "Approved"
  post.channels = [channel]
  post.accountIds = [account.id]
  post.delivery = { [channel]: { status: "Failed", detail: "Rejected", revision: 1, rejected: [job] } }
  view.posts = [post]
  view.accounts = [account]
  view.workspaces = [workspace]

  return { post, view, workspace, account, job }
}

await test("one Google Business correction retains destination media and starts fresh approval for one account", () => {
  const channel = "Google Business"
  const { view, post, account, job } = setup(channel, "Social")
  view.accounts.push({ ...account, id: "other" })
  post.accountIds.push("other")
  post.delivery[channel].rejected.push({ ...job, id: "other-job", attempt: "other-attempt", accountId: "other" })
  post.variants[channel] = "Original caption"
  post.channelMedia = { [channel]: [{ asset: "photo", alt: "The front door" }] }
  post.approvals = [{ name: "A", role: "Editor", revision: 1 }]
  post.reviewRound = "past"
  view.preferences[post.workspaceId + "Schedule after approval"] = "yes"
  const targets = recoveryTargets(post, view.accounts, false)
  assert.equal(targets.length, 2)
  const edit = { channel, revision: 1, attempt: job.attempt, body: "One branch only" }
  assert.equal(createCorrection(view, post, targets[0], { ...edit, body: "x".repeat(1501) }, new Date()), undefined)
  const correction = createCorrection(view, post, targets[0], edit, new Date())
  assert.deepEqual(correction.accountIds, [account.id])
  assert.deepEqual(correction.channels, [channel])
  assert.equal(correction.asset, "photo")
  assert.equal(correction.alt, "The front door")
  assert.equal(correction.approvals, undefined)
  assert.equal(correction.scheduleAfterApproval, false)
  assert.notEqual(correction.reviewRound, post.reviewRound)
  assert.equal(correction.status, "In review")
  assert.equal(post.approvals.length, 1)
  assert.equal(post.variants[channel], "Original caption")
  assert.equal(eligibleToSend(post, account, Date.now()), false)
  assert.deepEqual(
    recoveryTargets(post, view.accounts, false).map((item) => item.account.id),
    ["other"]
  )
})

await test("article corrections target the original blog and drop the stale publication URL", () => {
  const channel = "Shopify"
  const { view, post, account, job } = setup(channel, "Article")
  post.variants = { accountId: account.id, blogId: "blog", slug: "original", link: "https://simulation.invalid/post" }
  const [target] = recoveryTargets(post, view.accounts, false)
  const edit = { channel, revision: 1, attempt: job.attempt, title: "Updated title", body: "Updated article" }
  const correction = createCorrection(view, post, target, edit, new Date())
  assert.deepEqual(correction.variants, { accountId: account.id, blogId: "blog", slug: "original" })
  assert.equal(correction.title, edit.title)
  assert.equal(correction.body, edit.body)
  assert.equal(post.title, "Title")
  assert.equal(correction.date, "")
})

await test("a failed label alone never authorizes retry or correction", () => {
  const { view, post } = setup("X")
  delete post.delivery.X.rejected
  assert.deepEqual(recoveryTargets(post, view.accounts, false), [])
  assert.deepEqual(recoveryTargets(post, view.accounts, true), [])
  post.status = "Published"
  assert.deepEqual(recoveryTargets(post, view.accounts, false), [])
  assert.equal(recoveryTargets(post, view.accounts, true).length, 1)
  post.revision++
  assert.deepEqual(recoveryTargets(post, view.accounts, true), [])
})

async function fixture(t) {
  const { db, sql } = database()
  t.after(() => sql.close())
  const organizationId = "demo:local"
  const { workspace, view, post, account, job } = setup("LinkedIn")
  post.channels.push("X")
  post.delivery.X = { status: "Published", detail: "Published", revision: 1 }
  post.approvals = [{ name: "Sam", role: "Editor", revision: 1 }]
  sql.prepare("INSERT INTO organizations VALUES(?,0,'','{}')").run(organizationId)

  for (const [name, record] of Object.entries({ workspaces: workspace, accounts: account, posts: post })) {
    sql.prepare("INSERT INTO " + name + " VALUES(?,?,0,?)").run(organizationId, record.id, JSON.stringify(record))
  }

  sql
    .prepare(
      "INSERT INTO publications(organization_id,workspace_id,id,actor,created,post) VALUES(?,?,'publication','sample',0,?)"
    )
    .run(organizationId, workspace.id, post.id)

  const delivery = addDelivery(
    db,
    organizationId,
    "sample",
    "publication",
    post.id,
    workspace.id,
    await versionFor(post, account),
    account.platform,
    channelVersion(post, account.platform),
    0,
    0
  )

  db.batch(delivery.statements)
  Object.assign(job, { id: delivery.row.id, attempt: delivery.row.attempt })
  sql.prepare("UPDATE posts SET data=?").run(JSON.stringify(post))
  sql.exec("UPDATE deliveries SET state='failed',retryable=0")
  const body = { channel: account.platform, attempt: job.attempt, revision: 1, body: "Updated caption" }
  const path = "/posts/" + post.id + "/corrections"
  const retry = "/deliveries/" + job.id + "/attempts"

  function request(route, input, key = crypto.randomUUID(), actor, headers = {}) {
    return commandRoutes(
      new Request("http://localhost/api/organizations/sample" + route, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key, ...headers },
        body: JSON.stringify(input)
      }),
      { resourcesForApi: () => view },
      { revision: 0, document: view },
      { db, organizationId, headers: new Headers(), actor }
    )
  }

  return { request, path, retry, body, sql, post }
}

await test("correction checks role and identity, returns a replayable post and preserves the original result", async (t) => {
  const { request, path, retry, body, sql, post } = await fixture(t)
  assert.equal((await request(path, body, "reader", { access: "Reviewer", organizationId: "sample" })).status, 403)
  assert.equal((await request(path, { ...body, attempt: "obsolete" })).status, 409)
  assert.equal((await request(path, { ...body, revision: 2 })).status, 409)
  assert.equal((await request(path, { ...body, channel: "X" })).status, 409)
  assert.equal((await request(path, { ...body, body: " " })).status, 422)
  const result = await request(path, body, "save")
  assert.equal(result.status, 201)
  const correction = await result.json()
  assert.equal(result.headers.get("Location"), "/api/organizations/sample/posts/" + correction.id)
  assert.equal(correction.targets.length, 1)
  assert.deepEqual(await (await request(path, body, "save")).json(), correction)
  assert.equal((await request(path, { ...body, body: "Another edit" }, "save")).status, 409)
  assert.equal((await request(path, body)).status, 409)
  assert.equal((await request(retry)).status, 409)
  assert.equal(sql.prepare("SELECT count(*) AS n FROM posts").get().n, 2)
  assert.equal(sql.prepare("SELECT state FROM deliveries").get().state, "cancelled")
  const original = JSON.parse(sql.prepare("SELECT data FROM posts WHERE id=?").get(post.id).data)
  assert.deepEqual(original.delivery.X, post.delivery.X)
  assert.deepEqual(original.approvals, post.approvals)
  assert.equal(original.delivery.LinkedIn.corrections.destination, correction.id)
})

await test("lost receipts, an automatic retry, and a manual retry all block stale corrections", async (t) => {
  const { request, path, retry, body, sql } = await fixture(t)

  for (const state of ["needs_review", "unknown", "published", "sending"]) {
    sql.prepare("UPDATE deliveries SET state=?").run(state)
    assert.equal((await request(path, body)).status, 409)
  }

  sql.exec("UPDATE deliveries SET state='failed',retryable=1")
  assert.equal((await request(path, body)).status, 409)
  sql.exec("UPDATE deliveries SET retryable=0,retries=5")
  assert.equal((await request(retry, undefined, "old", undefined, { "If-Match": '"old"' })).status, 412)
  const result = await request(retry, undefined, "new", undefined, { "If-Match": '"' + body.attempt + '"' })
  assert.equal(result.status, 201)
  assert.equal((await request(path, body)).status, 409)
  assert.equal(sql.prepare("SELECT count(*) AS n FROM posts").get().n, 1)
  assert.equal(sql.prepare("SELECT state FROM deliveries").get().state, "pending")
  assert.deepEqual(JSON.parse(sql.prepare("SELECT data FROM posts").get().data).delivery.LinkedIn.rejected, [])
})
