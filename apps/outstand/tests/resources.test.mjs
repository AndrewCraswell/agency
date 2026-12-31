import assert from "node:assert/strict"
import { test } from "node:test"
import { inQueue } from "../src/application/reviewQueue.ts"
import { weeklyProgress } from "../src/domain/goals.ts"
import { postContent } from "../src/domain/model.ts"
import { createPost } from "../src/domain/posts.ts"

const origin = "http://127.0.0.1:4137"

async function open() {
  const first = await fetch(origin + "/api/organization")
  assert.equal(first.status, 200)

  const cookie = first.headers
    .getSetCookie()
    .find((value) => value.startsWith("outstand_demo="))
    .split(";")[0]

  const tag = first.headers.get("ETag")
  const state = await first.json()
  assert.equal(state.demo, true)
  assert.match(tag, /^W\/"\d+-[0-9a-f]{64}"$/)
  assert.equal(first.headers.has("Accept-Patch"), false)

  function request(path, method = "GET", body, headers = {}) {
    const options = { method, headers: { origin, cookie, ...headers } }

    if (body !== undefined) {
      options.body = JSON.stringify(body)
    }

    return fetch(new URL(path, origin), options)
  }

  return { request, tag, state }
}

await test("organization is read only and resource patches reject invalid or protected edits", async () => {
  const { request, tag, state } = await open()
  const path = "/api/organization"
  const changes = "/api/organizations/sample"
  const type = { "Content-Type": "application/json" }

  for (const method of ["PUT", "PATCH"]) {
    const result = await request(path, method, {})
    assert.equal(result.status, 405)
    assert.equal(result.headers.get("Allow"), "GET")
  }

  const batch = { since: 0, changes: [{ kind: "audit", id: "bad", value: [] }] }
  assert.equal((await request(changes, "PATCH", batch)).status, 415)
  assert.equal((await request(changes, "PATCH", { changes: [] }, type)).status, 400)
  assert.equal((await request(changes, "PATCH", batch, type)).status, 400)
  const post = createPost("Text", state.document.workspaces[0].id, "New post", "Hello")
  const invalid = await request(changes + "/posts", "PATCH", { prepend: [post] }, { ...type, "If-Match": tag })
  assert.equal(invalid.status, 428)
  assert.equal((await request(path)).headers.get("ETag"), tag)
})

const root = "/api/organizations/sample"

await test("weekly and review resources match the organization, with scoped pagination and strict queries", async () => {
  const {
    request,
    state: { document: w }
  } = await open()

  const first = "2026-06-08"
  const plan = await (await request(root + "/weekly-plans/" + first)).json()
  assert.equal(plan.until, "2026-06-15")
  assert.deepEqual(
    plan.workspaces.map((c) => c.planned),
    weeklyProgress(w.workspaces, w.posts, new Date(first + "T12:00:00")).goals.map((g) => g.goals[0].actual)
  )
  const workspaceId = w.workspaces[0].id
  const byWorkspace = await (await request(root + "/weekly-plans/" + first + "?workspaceId=" + workspaceId)).json()
  assert.deepEqual(byWorkspace.workspaces, [plan.workspaces[0]])
  assert.equal(byWorkspace.workspaces[0].workspaceId, workspaceId)
  assert.equal((await request(root + "/weekly-plans/" + first + "?workspaceId=unrelated")).status, 404)
  const list = await (await request(root + "/reviews?limit=1")).json()
  assert.equal(list.counts.pending, inQueue(w.posts, "In review").length)
  assert.equal(list.items.length, 1)
  assert.deepEqual(await (await request(root + "/reviews/" + list.items[0].id)).json(), list.items[0])
  const filtered = await (await request(root + "/reviews?accountId=unknown")).json()
  assert.deepEqual(filtered.items, [])
  const firstPage = await (await request(root + "/posts?from=2020-01-01&until=2040-01-01&limit=1")).json()
  assert.equal(firstPage.items.length, 1)
  const secondPage = await (await request(firstPage.next)).json()
  assert.notEqual(secondPage.items[0].id, firstPage.items[0].id)
  assert.equal((await request("/api/organizations/unrelated/posts/" + firstPage.items[0].id)).status, 404)

  for (const path of [
    "/weekly-plans/2026-02-30",
    "/reviews?queue=unknown",
    "/reviews?limit=1&limit=2",
    "/posts?limit=10",
    "/reviews?actor=admin"
  ]) {
    const response = await request(root + path)
    assert.equal(response.status, 400)
    assert.match(response.headers.get("Content-Type"), /^application\/problem\+json/)
    assert.equal((await response.json()).status, 400)
  }

  const locked = w.posts.find((p) => p.status === "In review")
  const url = root + "/posts/" + locked.id
  const item = await request(url)
  assert.equal(
    (
      await request(
        url,
        "PATCH",
        { body: "Locked" },
        { "Content-Type": "application/merge-patch+json", "If-Match": item.headers.get("ETag") }
      )
    ).status,
    409
  )
})

await test("a draft edit checks permissions, media ownership and stale state and is visible in the desktop document", async () => {
  const {
    request,
    state: { document: w }
  } = await open()

  const draft = createPost("Text", w.workspaces[0].id, "Opening hours", "8 AM")

  const add = await request(
    root + "/posts",
    "PATCH",
    { prepend: [draft] },
    { "Content-Type": "application/json", "If-Match": '"0"' }
  )

  assert.equal(add.status, 200)
  const url = root + "/posts/" + draft.id
  const get = await request(url)
  assert.equal(get.status, 200)
  const type = { "Content-Type": "application/merge-patch+json" }
  const headers = { ...type, "If-Match": get.headers.get("ETag") }
  const change = { body: "9 AM" }
  assert.equal((await request(url, "PATCH", change, type)).status, 428)
  const foreign = w.media.find((asset) => asset.workspaceId !== draft.workspaceId)

  for (const invalid of [{}, { actor: "alice" }, { body: null }, { assetIds: [foreign.id] }, { status: "Published" }]) {
    assert.equal((await request(url, "PATCH", invalid, headers)).status, 422)
  }

  const saved = await request(url, "PATCH", change, headers)
  assert.equal(saved.status, 200)
  assert.notEqual(saved.headers.get("ETag"), headers["If-Match"])
  assert.equal((await saved.json()).revision, 2)
  assert.equal((await request(url, "PATCH", { body: "10 AM" }, headers)).status, 412)
  const current = await (await request("/api/organization")).json()
  assert.equal(current.document.posts[0].body, "9 AM")
  assert.equal(current.document.posts[0].title, draft.title)
  assert.deepEqual(current.document.posts[0].history, [{ ...postContent.parse(draft), revision: 1 }])
})

await test("workspace collection pages and detail routes agree with the desktop projection", async () => {
  const { request, state } = await open()

  for (const name of ["workspaces", "accounts", "metrics", "media", "alerts", "reports", "conversations"]) {
    const path = root + "/" + name
    const res = await request(path + "?limit=2")
    assert.equal(res.status, 200, name)
    const { items } = await res.json()
    assert.deepEqual(items, state.document[name].slice(0, 2))
    assert.ok(items.length, name)
    const item = await request(path + "/" + encodeURIComponent(items[0].id))
    assert.equal(item.status, 200, name)
    assert.deepEqual(await item.json(), items[0])
  }
})
