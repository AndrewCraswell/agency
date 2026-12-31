import assert from "node:assert/strict"
import { test } from "node:test"
import { channelTransport } from "../src/adapters/server/channelTransport.ts"
import { commandRoutes } from "../src/adapters/server/commandRoutes.server.ts"
import { deliveryStore } from "../src/adapters/server/deliveryWorker.server.ts"
import { addDelivery } from "../src/adapters/server/enqueue.server.ts"
import { publicationRequest } from "../src/adapters/server/publicationRequest.ts"
import { applyResult } from "../src/adapters/server/scheduleEvents.server.ts"
import { sandboxPublisher } from "../src/adapters/server/simulatedPublishing.server.ts"
import { zernioPublisher } from "../src/adapters/server/zernioPublishing.server.ts"
import { resolveInstant, versionFor } from "../src/application/deliveryPolicy.ts"
import { runDue } from "../src/application/dispatch.ts"
import { channelVersion } from "../src/domain/approval.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"
import { database } from "./database.mjs"

async function setup(t) {
  const { db, sql } = database()
  t.after(() => sql.close())
  const organizationId = "demo:local"
  const view = emptyOrganization("Local")
  const workspace = newWorkspace("Local")
  const account = { id: "a", workspaceId: workspace.id, platform: "X", name: "Test", state: "Sample" }
  const post = createPost("Text", workspace.id, "Only local", "Message")
  post.status = "Approved"
  post.channels = ["X"]
  view.posts = [post]
  view.accounts = [account]
  view.workspaces = [workspace]
  sql.prepare("INSERT INTO organizations VALUES(?,0,'',?)").run(
    organizationId,
    JSON.stringify({
      name: view.name,
      displayName: view.displayName,
      selected: view.selected,
      preferences: {},
      events: []
    })
  )

  for (const [name, record] of Object.entries({ workspaces: workspace, accounts: account, posts: post })) {
    sql.prepare("INSERT INTO " + name + " VALUES(?,?,0,?)").run(organizationId, record.id, JSON.stringify(record))
  }

  sql
    .prepare(
      "INSERT INTO publications(organization_id,workspace_id,id,actor,created,post) VALUES(?,?,'publication','sample',0,?)"
    )
    .run(organizationId, workspace.id, post.id)

  const job = addDelivery(
    db,
    organizationId,
    "sample",
    "publication",
    post.id,
    workspace.id,
    await versionFor(post, account),
    "X",
    channelVersion(post, "X"),
    0,
    0
  )

  db.batch(job.statements)
  const store = deliveryStore(db)
  const provider = sandboxPublisher(db)
  const clock = () => new Date(0)
  const lookup = () => sql.prepare("SELECT * FROM deliveries").get()

  return { store, provider, clock, lookup, sql, view, post, db, organizationId }
}

await test("an accepted post waits for the correct destination receipt and never sends twice", async (t) => {
  const { db, store, clock, lookup } = await setup(t)
  const sent = []

  const provider = zernioPublisher(
    db,
    (job) =>
      channelTransport("simulation", async (url, init) => {
        sent.push(init.method)

        if (init.method === "POST") {
          assert.equal(init.headers.get("Idempotency-Key"), job.attempt)
        }

        return Response.json(
          {
            id: "pending",
            externalId: job.attempt,
            platforms: [
              {
                accountId: sent.length > 2 ? "another" : "a",
                platform: "twitter",
                status: sent.length > 2 ? "published" : "processing",
                platformPostUrl: "https://simulation.invalid/wrong"
              }
            ]
          },
          { status: init.method === "POST" ? 202 : 200 }
        )
      }),
    () => assert.fail("A text post has no media")
  )

  await runDue(store, provider, clock)
  assert.equal(lookup().state, "unknown")
  await runDue(store, provider, () => new Date(61000))
  assert.equal(lookup().state, "needs_review")
  assert.equal(lookup().url, null)
  assert.deepEqual(sent, ["POST", "GET", "GET"])
})

await test("article delivery binds the blog, formats safe HTML, and records the canonical article link", async (t) => {
  const { db, store, provider, clock, lookup, sql, post, organizationId } = await setup(t)
  post.format = "Article"
  post.channels = ["Shopify"]
  post.body = "## Summer\n\n**Iced** <script>"
  post.asset = "photo"
  post.alt = "Coffee on ice"
  post.variants = {
    accountId: "a",
    blogId: "local-a",
    slug: "summer",
    author: "Taylor",
    tags: "coffee, summer",
    seoTitle: "Summer drinks"
  }
  sql.prepare("UPDATE accounts SET data=json_set(data,'$.platform','Shopify')").run()
  sql.prepare("UPDATE posts SET data=?").run(JSON.stringify(post))
  sql.prepare("UPDATE deliveries SET content=?,platform='Shopify'").run(channelVersion(post, "Shopify"))
  await runDue(store, provider, clock)
  assert.equal(lookup().state, "published")
  const { body, path } = JSON.parse(sql.prepare("SELECT request FROM provider_receipts").get().request)
  assert.equal(path, "blogs/local-a/articles")
  assert.equal(body.bodyHtml, "<h2>Summer</h2>\n<p><strong>Iced</strong> &lt;script&gt;</p>")
  assert.equal(body.image.altText, "Coffee on ice")
  assert.equal(body.author, "Taylor")
  assert.equal(body.seo.title, "Summer drinks")
  assert.deepEqual(body.tags, ["coffee", "summer"])
  db.batch(
    await applyResult(db, organizationId, { delivery: lookup().id, post: post.id, workspaceId: post.workspaceId })
  )
  assert.equal(JSON.parse(sql.prepare("SELECT data FROM posts").get().data).variants.link, lookup().url)
  assert.throws(
    () =>
      publicationRequest(
        { ...lookup(), workspaceId: post.workspaceId, destination: "another" },
        () => "https://simulation.invalid/media"
      ),
    /Choose a blog/
  )
})

await test("a partial publication retries only the failed destination and preserves the other receipt", async (t) => {
  const { store, provider, clock, db, sql, organizationId, post, view, lookup } = await setup(t)
  const first = lookup()
  const second = { ...view.accounts[0], platform: "LinkedIn", id: "b" }
  view.accounts.push(second)
  post.channels.push(second.platform)
  sql.prepare("INSERT INTO accounts VALUES(?,?,1,?)").run(organizationId, second.id, JSON.stringify(second))
  sql.prepare("UPDATE posts SET data=?").run(JSON.stringify(post))

  const job = addDelivery(
    db,
    organizationId,
    "sample",
    "publication",
    post.id,
    post.workspaceId,
    await versionFor(post, second),
    second.platform,
    channelVersion(post, second.platform),
    0,
    0
  )

  db.batch(job.statements)
  sql.prepare("INSERT INTO delivery_faults VALUES(?,?,?)").run(organizationId, job.row.id, "reject")
  await runDue(store, provider, clock)

  async function update(delivery) {
    db.batch(await applyResult(db, organizationId, { delivery, post: post.id, workspaceId: post.workspaceId }))

    return JSON.parse(sql.prepare("SELECT data FROM posts").get().data)
  }

  const receipt = () => sql.prepare("SELECT * FROM provider_receipts WHERE delivery=?").get(first.id)
  const original = receipt()
  assert.equal((await update(first.id)).delivery.X.status, "Published")
  const partial = await update(job.row.id)
  assert.equal(partial.delivery.LinkedIn.status, "Failed")
  assert.equal(partial.delivery.LinkedIn.rejected[0].accountId, second.id)
  view.posts = [partial]

  const retry = await commandRoutes(
    new Request("http://localhost/api/organizations/sample/deliveries/" + job.row.id + "/attempts", {
      method: "POST",
      headers: { "Idempotency-Key": "retry-linkedin" }
    }),
    { resourcesForApi: () => view },
    { revision: 2, document: view },
    { db, organizationId, headers: new Headers() }
  )

  assert.equal(retry.status, 201)
  assert.equal(await runDue(store, provider, () => new Date()), 1)
  assert.equal((await update(job.row.id)).status, "Published")
  assert.deepEqual(receipt(), original)
  assert.equal(sql.prepare("SELECT count(*) n FROM simulated_receipts").get().n, 2)
  assert.equal(sql.prepare("SELECT count(*) n FROM delivery_attempts WHERE delivery=?").get(first.id).n, 1)
})

await test("the queue leases once, reconciles a lost confirmation and fences a late worker", async (t) => {
  const { store, provider, lookup, sql } = await setup(t)
  const [ref] = await store.due(0, 10)
  const job = await store.claim(ref, 0)
  assert.equal(await store.claim(ref, 10), null)
  assert.equal(await store.check(job, 0), "send")
  await provider.send(job)
  await runDue(store, provider, () => new Date(61000))
  assert.equal(lookup().state, "published")
  assert.equal(await store.finish(job, { state: "failed", retryable: true }, 62000), false)
  assert.equal(sql.prepare("SELECT count(*) n FROM simulated_receipts").get().n, 1)
  assert.equal(sql.prepare("SELECT state FROM delivery_attempts").get().state, "confirmed")
})

await test("a simulated timeout reconciles one receipt and applies the published result once", async (t) => {
  const { store, provider, clock, lookup, sql, organizationId, db, post } = await setup(t)
  sql.prepare("INSERT INTO delivery_faults VALUES(?,?,?)").run(organizationId, lookup().id, "timeout")
  await runDue(store, provider, clock)
  assert.equal(lookup().state, "unknown")
  await runDue(store, provider, () => new Date(61000))
  assert.equal(lookup().state, "published")
  const event = { delivery: lookup().id, post: post.id, workspaceId: post.workspaceId }
  db.batch(await applyResult(db, organizationId, event))
  assert.equal(JSON.parse(sql.prepare("SELECT data FROM posts").get().data).status, "Published")
  assert.deepEqual(await applyResult(db, organizationId, event), [])
  assert.equal(sql.prepare("SELECT count(*) n FROM simulated_receipts").get().n, 1)
})

await test("a rejected account offers one retry without a receipt", async (t) => {
  const { store, provider, clock, lookup, sql, organizationId, db, post } = await setup(t)
  sql.prepare("INSERT INTO delivery_faults VALUES(?,?,?)").run(organizationId, lookup().id, "reject")
  await runDue(store, provider, clock)
  assert.equal(lookup().state, "failed")
  db.batch(
    await applyResult(db, organizationId, { delivery: lookup().id, post: post.id, workspaceId: post.workspaceId })
  )
  const result = JSON.parse(sql.prepare("SELECT data FROM posts").get().data)
  assert.equal(result.delivery.X.rejected[0].id, lookup().id)
  assert.equal(sql.prepare("SELECT count(*) n FROM simulated_receipts").get().n, 0)
})

await test("an ambiguous send is never sent again without a reliable outcome", async (t) => {
  const { store, lookup, clock } = await setup(t)
  let sends = 0

  const adapter = {
    send() {
      sends++
      throw new Error("timeout")
    },
    reconcile() {
      return { state: "needs_review" }
    }
  }

  await runDue(store, adapter, clock)
  assert.equal(lookup().state, "unknown")
  await runDue(store, adapter, () => new Date(61000))
  assert.equal(lookup().state, "needs_review")
  assert.equal(sends, 1)
})

await test("held work rechecks eligibility and edited content cancels before dispatch", async (t) => {
  const { store, provider, clock, lookup, sql, post } = await setup(t)
  sql.exec("UPDATE accounts SET data=json_set(data,'$.state','Disconnected')")
  await runDue(store, provider, clock)
  assert.equal(lookup().state, "held")
  sql.prepare("UPDATE posts SET data=?").run(JSON.stringify({ ...post, body: "Updated" }))
  await runDue(store, provider, () => new Date(61000))
  assert.equal(lookup().state, "cancelled")
  assert.equal(sql.prepare("SELECT count(*) n FROM simulated_receipts").get().n, 0)
})

await test("confirmed rejection creates a retrievable retry attempt, never another delivery", async (t) => {
  const { store, provider, clock, lookup, sql, view, db, organizationId } = await setup(t)
  await runDue(store, { send: () => ({ state: "failed", retryable: true }) }, clock)
  assert.equal(lookup().state, "failed")
  const root = "http://localhost/api/organizations/sample/deliveries/" + String(lookup().id) + "/attempts"

  const call = (path, method) =>
    commandRoutes(
      new Request(new URL(path, root), { method, headers: { "Idempotency-Key": "retry" } }),
      { resourcesForApi: () => view },
      { revision: 0, document: view },
      { db, organizationId, headers: new Headers() }
    )

  const result = await call(root, "POST")
  assert.equal(result.status, 201)
  const location = result.headers.get("Location")
  assert.equal((await call(root, "POST")).headers.get("Location"), location)
  assert.equal((await (await call(location, "GET")).json()).state, "pending")
  await runDue(store, provider, () => new Date())
  assert.equal((await (await call(location, "GET")).json()).state, "confirmed")
  assert.equal(sql.prepare("SELECT count(*) n FROM delivery_attempts").get().n, 2)
  assert.equal(lookup().state, "published")
})

await test("scheduling rejects skipped wall times, ambiguous times and mismatched offsets", () => {
  const time = { localTime: "2027-11-07T01:30", zone: "America/Los_Angeles" }
  assert.equal(resolveInstant(time), undefined)
  assert.equal(resolveInstant({ ...time, offset: "-07:00" }), Date.parse("2027-11-07T08:30Z"))
  assert.equal(resolveInstant({ ...time, offset: "-08:00" }), Date.parse("2027-11-07T09:30Z"))
  assert.equal(resolveInstant({ ...time, offset: "+02:00" }), undefined)
  assert.equal(resolveInstant({ ...time, localTime: "2027-03-14T02:30" }), undefined)
})

await test("a week without receipt service never causes another send, even with competing workers", async (t) => {
  const { store, provider, sql, lookup, db, organizationId, post } = await setup(t)
  let sends = 0

  const outage = {
    async send(job) {
      sends++
      await provider.send(job)
      throw new Error("Lost confirmation")
    },
    reconcile() {
      throw new Error("Provider offline")
    }
  }

  const day = 86400000

  for (let i = 0; i < 7; i++) {
    const clock = () => new Date(i * day)
    await Promise.all([runDue(store, outage, clock), runDue(store, outage, clock)])
    assert.equal(lookup().state, "unknown")
    assert.equal(sends, 1)
  }

  await runDue(store, provider, () => new Date(7 * day))
  assert.equal(lookup().state, "published")
  const event = { post: post.id, workspaceId: post.workspaceId, delivery: lookup().id }
  db.batch(await applyResult(db, organizationId, event))
  assert.deepEqual(await applyResult(db, organizationId, event), [])
  assert.equal(sql.prepare("SELECT count(*) n FROM simulated_receipts").get().n, 1)
})

await test("preflight outage and expired access hold a job until the same connection is restored", async (t) => {
  const { store, provider, sql, clock, lookup } = await setup(t)

  const unavailable = {
    ...store,
    check() {
      throw new Error("Directory offline")
    }
  }

  await runDue(unavailable, provider, clock)
  assert.equal(lookup().state, "held")
  sql.exec("UPDATE accounts SET data=json_set(data,'$.expiresAt','1970-01-01T00:00:30.000Z')")
  await runDue(store, provider, () => new Date(86400000))
  assert.equal(lookup().state, "held")
  assert.equal(sql.prepare("SELECT count(*) n FROM simulated_receipts").get().n, 0)
  sql.exec("UPDATE accounts SET data=json_remove(data,'$.expiresAt')")
  await runDue(store, provider, () => new Date(2 * 86400000))
  assert.equal(lookup().state, "published")
})
