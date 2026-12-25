import assert from "node:assert/strict"
import { test } from "node:test"
import { resourcePatch } from "../src/application/resourcePatch.ts"
import { createPost } from "../src/domain/posts.ts"
import { requireSandbox, sandbox as origin } from "./view.mjs"

await requireSandbox()

const root = "/api/organizations/sample"

async function sample() {
  const first = await fetch(origin + "/api/organization")
  assert.equal(first.status, 200)

  const cookie = first.headers
    .getSetCookie()
    .find((s) => s.startsWith("outstand_demo="))
    .split(";")[0]

  const state = await first.json()

  async function request(path, method = "GET", body, key) {
    const headers = { origin, cookie, "Content-Type": "application/json" }

    if (method === "DELETE" && key) {
      headers["If-Match"] = key
    } else if (key) {
      headers["Idempotency-Key"] = key
    }

    const options = { method, headers }

    if (method === "PATCH" && !path) {
      const patch = resourcePatch(body)
      path = patch.suffix
      Object.assign(headers, patch.headers)
      options.body = JSON.stringify(patch.body)
    } else if (body !== undefined) {
      options.body = JSON.stringify(body)
    }

    return fetch(origin + (path.startsWith("/api/") ? path : root + path), options)
  }

  async function create(path, body, key = crypto.randomUUID()) {
    const res = await request(path, "POST", body, key)
    const value = await res.json()
    assert.equal(res.status, 201, JSON.stringify(value))
    const location = res.headers.get("Location")
    assert.ok(location.endsWith("/" + value.id))
    const stored = await request(location)
    assert.equal(stored.status, 200)
    assert.deepEqual(await stored.json(), value)
    const replay = await request(path, "POST", body, key)
    assert.equal(replay.status, 201)
    assert.equal(replay.headers.get("Location"), location)
    assert.deepEqual(await replay.json(), value)

    return { location, value }
  }

  return { request, create, state }
}

await test("different records commit concurrently, overlapping edits roll back as one unit", async () => {
  const { request, state } = await sample()
  const [a, b, c] = state.document.posts
  const edit = (post, title) => ({ kind: "posts", id: post.id, value: { ...post, title } })
  const change = (...changes) => request("", "PATCH", { since: state.revision, changes })
  const results = await Promise.all([change(edit(a, "One")), change(edit(b, "Two"))])
  assert.deepEqual(
    results.map((r) => r.status),
    [200, 200]
  )
  assert.equal((await change(edit(c, "Must roll back"), edit(a, "Stale"))).status, 412)
  const loaded = await (await request("/api/organization")).json()
  assert.equal(loaded.revision, state.revision + 2)
  assert.deepEqual(
    loaded.document.posts.slice(0, 3).map((p) => p.title),
    ["One", "Two", c.title]
  )
})

await test("request progress, scope, concurrent duplicate creation, revocation and key collisions", async () => {
  const { request, state } = await sample()
  const workspace = state.document.workspaces[0]
  const path = "/workspaces/" + workspace.id + "/connection-requests"
  const body = { platforms: ["instagram", "googlebusiness"] }
  assert.equal((await request(path, "POST", body)).status, 400)
  assert.equal((await request(path, "POST", { platforms: ["missing"] }, "bad")).status, 422)
  const key = crypto.randomUUID()
  const pair = await Promise.all([request(path, "POST", body, key), request(path, "POST", body, key)])
  assert.deepEqual(
    pair.map((r) => r.status),
    [201, 201]
  )
  const location = pair[0].headers.get("Location")
  assert.equal(pair[1].headers.get("Location"), location)
  const row = await pair[0].json()
  assert.deepEqual(await pair[1].json(), row)
  assert.deepEqual(await (await request(location)).json(), row)
  assert.equal(row.targets.length, 2)
  assert.equal((await request(path, "POST", { platforms: ["instagram"] }, key)).status, 409)
  assert.equal((await (await sample()).request(location)).status, 404)
  assert.equal((await request(location, "DELETE")).status, 204)
  assert.equal((await request(location)).status, 404)
})

await test("decisions pin the shown content and replay the original receipt after the vote", async () => {
  const { request, create, state } = await sample()
  const post = createPost("Text", state.document.workspaces[0].id, "Review", "Local review test")
  post.status = "Approved"
  post.clientReview = post.channels
  post.reviewRound = crypto.randomUUID()
  const changes = [{ kind: "posts", id: post.id, value: post, insert: "first" }]
  assert.equal((await request("", "PATCH", { since: state.revision, changes })).status, 200)
  const list = await (await request("/reviews?queue=with_clients")).json()
  const review = list.items.find((item) => item.id === post.reviewRound)
  assert.ok(review)
  const path = "/reviews/" + review.id + "/decisions"
  const body = { targets: review.targets, expectedReviewRevision: review.revision, decision: "approve" }
  assert.equal(
    (await request(path, "POST", { ...body, targets: [{ ...body.targets[0], contentVersion: "other" }] }, "stale"))
      .status,
    409
  )
  const { value } = await create(path, body)
  assert.deepEqual(
    value.accepted,
    body.targets.map((t) => t.destinationId)
  )
  assert.equal((await request(path, "POST", body, "new")).status, 409)
})

await test("report snapshots stay frozen across edits and a share can be revoked from either API", async () => {
  const { create, request, state } = await sample()
  const report = state.document.reports[0]
  const path = "/reports/" + report.id
  const initial = await (await request(path + "/snapshots/1")).json()
  assert.equal(initial.revision, 1)
  const { location } = await create(path + "/shares", { snapshotRevision: 1 })

  const shares = await (await request(path + "/shares")).json()
  assert.equal(shares.items.length, 1)

  const status = await (
    await request("/api/report-links", "POST", {
      action: "status",
      report: report.id,
      revision: state.revision,
      recipient: null
    })
  ).json()

  assert.ok(status.url)
  const token = new URL(status.url).hash.slice(1)
  const read = () => request("/api/shared-report", "POST", { token })
  assert.equal((await read()).status, 200)
  const changes = [{ kind: "reports", id: report.id, value: { ...report, body: "Updated results" } }]
  assert.equal((await request("", "PATCH", { since: state.revision, changes })).status, 200)
  assert.deepEqual(await (await request(path + "/snapshots/1")).json(), initial)
  assert.equal((await (await request(path + "/snapshots/2")).json()).sections[0].body, "Updated results")
  assert.equal((await request(location, "DELETE")).status, 204)
  assert.equal((await read()).status, 404)
  assert.equal((await request(location)).status, 404)
})

// Dispatch and receipt jobs can also be picked up by the local background worker.
async function awaitPublication(request, resource, { tick, projected } = {}) {
  const deadline = Date.now() + 45000

  do {
    if (tick) {
      assert.equal((await tick()).status, 200)
    }

    const poll = await request(resource)
    assert.equal(poll.status, 200)
    const result = await poll.json()
    assert.equal(result.deliveries.length, 1)
    const [delivery] = result.deliveries

    if (delivery.state === "published" && (!projected || (await projected()))) {
      assert.equal(new URL(delivery.remoteUrl).hostname, "simulation.invalid")

      return result
    }

    assert.notEqual(delivery.state, "failed")
    assert.notEqual(delivery.state, "cancelled")
    await new Promise((resolve) => setTimeout(resolve, tick ? 250 : 1000))
  } while (Date.now() < deadline)

  assert.fail("Timed out waiting for a local publishing receipt")
}

await test("slots are atomic and local publishing resolves each destination independently", async () => {
  const { create, request, state } = await sample()
  const post = createPost("Text", state.document.workspaces[0].id, "Local trial", "Test only")
  post.status = "Approved"
  post.channels = ["X", "LinkedIn"]
  const changes = [{ kind: "posts", id: post.id, insert: "first", value: post }]
  assert.equal((await request("", "PATCH", { since: state.revision, changes })).status, 200)
  const { targets } = await (await request("/posts/" + post.id)).json()
  assert.equal(targets.length, 2)
  const slot = { localTime: "2090-02-01T10:00", zone: "America/Los_Angeles", postId: post.id, target: targets[0] }
  const path = "/reservation-batches"
  const payload = { slots: [slot] }
  assert.equal(
    (await request(path, "POST", { slots: [slot, { ...slot, localTime: "2090-02-30T09:00" }] }, "bad")).status,
    409
  )
  const disposable = await create(path, payload)
  const tag = (await request(disposable.location)).headers.get("ETag")
  assert.equal((await request(disposable.location, "DELETE", undefined, tag)).status, 204)
  assert.equal((await request(disposable.location)).status, 404)
  const batch = await create(path, payload)
  assert.equal(batch.value.reservations[0].instant, "2090-02-01T18:00:00.000Z")
  assert.equal((await request(path, "POST", payload, "taken")).status, 409)

  const scheduled = await create("/publications", {
    postId: post.id,
    targets: [targets[0]],
    reservationBatchId: batch.value.id
  })

  const usedTag = (await request(batch.location)).headers.get("ETag")
  assert.equal((await request(batch.location, "DELETE", undefined, usedTag)).status, 409)
  const immediate = await create("/publications", { postId: post.id, targets: [targets[1]] })

  const processDeliveries = () =>
    fetch(origin + "/api/local/delivery-runs", {
      method: "POST",
      headers: { origin, "X-Outstand-Local": "simulate" }
    })

  const published = state.document.accounts.find((item) => item.id === targets[1].destinationId)

  const done = await awaitPublication(request, immediate.location, {
    tick: processDeliveries,
    projected: async () => {
      const latest = await (await request("/api/organization")).json()
      const item = latest.document.posts.find((p) => p.id === post.id)

      return item.delivery?.[published.platform]?.status === "Published"
    }
  })

  assert.equal((await (await request(scheduled.location)).json()).deliveries[0].state, "pending")
  assert.equal((await request(done.deliveries[0].attempts, "POST", undefined, "again")).status, 409)
  assert.equal((await request(done.deliveries[0].attempts + "/absent")).status, 404)
  const latestState = await (await request("/api/organization")).json()
  const current = latestState.document.posts.find((item) => item.id === post.id)
  assert.equal(current.delivery[published.platform].status, "Published")
  const edited = { ...current, body: "Changed", revision: current.revision + 1 }
  const edit = (since) => request("", "PATCH", { since, changes: [{ kind: "posts", id: post.id, value: edited }] })

  assert.equal((await edit(state.revision + 1)).status, 412)
  assert.equal((await edit(latestState.revision)).status, 200)
  assert.equal((await (await request(scheduled.location)).json()).deliveries[0].state, "cancelled")
  assert.equal((await (await request(immediate.location)).json()).deliveries[0].state, "published")
  const { targets: latest } = await (await request("/posts/" + post.id)).json()
  await create(path, { slots: [{ ...slot, target: latest[0] }] })
})

await test("a desktop schedule reaches the local worker without a manual tick", async () => {
  const { state, request } = await sample()
  const post = createPost("Text", state.document.workspaces[0].id, "Scheduled locally", "A simulation")
  post.status = "Scheduled"
  post.date = new Date(Date.now() + 2000).toISOString()
  post.channels = ["LinkedIn"]
  const changes = [{ kind: "posts", id: post.id, insert: "first", value: post }]
  assert.equal((await request("", "PATCH", { since: state.revision, changes })).status, 200)
  const read = await request("/posts/" + post.id)
  const resource = read.headers.get("Link")?.match(/^<([^>]+)>/)?.[1]
  assert.ok(resource)
  await awaitPublication(request, resource)
})

await test("preferences use independent keys and a post ETag survives an unrelated edit", async () => {
  const { state, request } = await sample()
  const since = state.revision
  const read = () => request("/posts/" + state.document.posts[0].id)
  const tag = (await read()).headers.get("ETag")

  const change = (id, value) => request("", "PATCH", { since, changes: [{ kind: "preferences", id, value }] })

  assert.equal((await change("a", "first")).status, 200)
  assert.equal((await change("b", "second")).status, 200)
  assert.equal((await change("a", "obsolete")).status, 412)
  const data = await (await request("/api/organization")).json()
  assert.equal(data.document.preferences.a, "first")
  assert.equal(data.document.preferences.b, "second")
  assert.equal((await read()).headers.get("ETag"), tag)
})

await test("final approval creates a reserved delivery per account and list cursors survive unrelated edits", async () => {
  const { request, create, state } = await sample()
  const workspaceId = state.document.workspaces[0].id
  const post = createPost("Text", workspaceId, "Approved schedule", "Local preview")
  post.status = "Approved"
  post.clientReview = post.channels
  post.reviewRound = crypto.randomUUID()
  post.scheduleAfterApproval = true
  post.date = "2090-05-01T10:00"
  const changes = [{ kind: "posts", id: post.id, value: post, insert: "first" }]
  assert.equal((await request("", "PATCH", { since: state.revision, changes })).status, 200)
  const round = "/reviews/" + post.reviewRound
  const review = await (await request(round)).json()
  const body = { targets: review.targets, expectedReviewRevision: review.revision, decision: "approve" }
  const { value } = await create(round + "/decisions", body)
  assert.equal(value.nextAction, "scheduled")
  const decisions = await (await request(round + "/decisions")).json()
  assert.deepEqual(decisions.items, [value])
  const queued = await (await request("/publications?workspaceId=" + workspaceId)).json()
  assert.equal(queued.items[0].postId, post.id)
  assert.equal(queued.items[0].deliveries.length, review.targets.length)
  const plan = await (await request("/reservation-batches")).json()
  assert.equal(plan.items[0].reservations.length, review.targets.length)
  const first = await (await request("/workspaces?limit=1")).json()
  const { revision } = await (await request("/api/organization")).json()
  assert.equal(
    (
      await request("", "PATCH", {
        since: revision,
        changes: [{ kind: "preferences", id: "label", value: "Planning" }]
      })
    ).status,
    200
  )
  const next = await request(first.next)
  assert.equal(next.status, 200)
  assert.notEqual((await next.json()).items[0].id, first.items[0].id)
})
