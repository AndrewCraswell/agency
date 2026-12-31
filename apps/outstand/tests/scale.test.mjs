import assert from "node:assert/strict"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { readJson } from "../src/adapters/httpClient.ts"
import { organizationTransport } from "../src/adapters/organizationTransport.ts"
import { OrganizationSession } from "../src/application/organizationSession.ts"
import { resourceChanges } from "../src/application/resourceChanges.ts"
import { changedRows, restoreRows } from "../src/application/workspaceRefresh.ts"
import catalog from "../src/catalog.json" with { type: "json" }
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"
import { matchingEntries, searchEntries } from "../src/shell/search.ts"
import { agency } from "./lifecycleSandbox.mjs"
import { capture, sandbox } from "./view.mjs"

await test("a single edit in 5,000 posts preserves unrelated records and produces a single resource write", async () => {
  const document = emptyOrganization("Local")
  const workspace = newWorkspace("North wind")
  document.workspaces.push(workspace)
  document.posts = Array.from({ length: 5000 }, (_, i) =>
    createPost("Text", workspace.id, "Update " + i, "A".repeat(500))
  )
  const writes = []

  const session = new OrganizationSession({
    open: async () => ({ document, demo: false, revision: 3 }),
    commit: async (_, batch) => {
      writes.push(batch)

      return { revision: batch.since + 1, alerts: [], audit: [] }
    }
  })

  await session.open(new AbortController().signal)
  const last = document.posts.at(-1)
  const saved = session.writePost({ ...last, body: "Edited" })
  assert.equal(await session.flush(), true)
  const result = session.snapshot().data
  assert.equal(document.posts.at(-1).body.length, 500)
  assert.equal(result.posts[2000], document.posts[2000])
  assert.equal(result.metrics, document.metrics)
  assert.deepEqual(writes, [{ since: 3, changes: [{ kind: "posts", id: last.id, value: saved }] }])
  session.setPreference("region", "West")
  session.selectClient(workspace.id, "planner")
  assert.equal(await session.flush(), true)
  assert.equal(session.snapshot().data.posts, result.posts)
  assert.deepEqual(writes[1].changes, resourceChanges(result, session.snapshot().data, false))
  assert.equal(writes.length, 2)
  session.setPreference("region", "West")
  await session.flush()
  assert.equal(writes.length, 2)
})

await test("refreshing 5,000 posts only transfers changed rows and restores exact order after deletion", (t) => {
  const original = emptyOrganization("Local")
  original.posts = Array.from({ length: 5000 }, (_, i) => createPost("Text", "local", "Update " + i, "A".repeat(500)))
  const first = createPost("Text", "local", "New post", "New")
  const last = { ...original.posts[4999], body: "Edited" }
  const current = { ...original, posts: [first, ...original.posts.slice(1, 4999), last] }
  const updates = [first, last, original.posts[0]].map(({ id }) => ({ kind: "posts", id }))
  const delta = changedRows(current, 3, updates)
  assert.deepEqual(delta.document.posts, [first, last])
  const restored = restoreRows(original, delta.document, delta.order)
  assert.deepEqual(restored, current)
  assert.equal(restored.posts[10], original.posts[10])
  assert.equal(restored.media, original.media)
  const bytes = Buffer.byteLength(JSON.stringify(delta))
  const full = Buffer.byteLength(JSON.stringify(current))
  t.diagnostic("Refresh bytes " + bytes + " of " + full)
  assert.ok(bytes < full / 10)
  assert.throws(() => restoreRows(original, { ...delta.document, posts: [] }, delta.order), /Reload/)
})

await test("the server only sends partial records for an exact agency and revision match", async () => {
  const { call, root, workspaceId } = await agency()
  const append = [createPost("Text", workspaceId, "News", "First")]
  await call(root + "/posts", "PATCH", { append }, { "If-Match": '"1"' })
  const { data, tag } = await call("organization")
  await call(root + "/preferences", "PATCH", { example: "Updated" }, { "If-Match": '"' + data.revision + '"' })
  const headers = { "If-None-Match": tag, "X-Outstand-Base": String(data.revision) }
  const next = await call("organization", "GET", undefined, headers)
  assert.deepEqual(next.data.order, { revision: data.revision })
  assert.deepEqual(next.data.document.posts, [])
  const full = await call("organization", "GET", undefined, { ...headers, "X-Outstand-Base": "1" })
  assert.equal(full.data.order, undefined)
  assert.equal(full.data.document.posts.length, 1)
  assert.deepEqual(restoreRows(data.document, next.data.document, next.data.order), full.data.document)
})

await test("typed API failures preserve server explanations without exposing a non-JSON proxy error", async () => {
  await assert.rejects(
    readJson(Response.json({ title: "Choose a destination.", code: "invalid" }, { status: 422 })),
    /Choose a destination/
  )
  await assert.rejects(
    readJson(Response.json({ error: "Account disconnected." }, { status: 400 })),
    /Account disconnected/
  )
  await assert.rejects(
    readJson(new Response("<html>bad gateway</html>", { status: 502 })),
    /Couldn’t complete the request/
  )
})

await test("refresh validates the current scope and consumes no document on 304", async () => {
  const first = await agency()
  const second = await agency()
  const { tag, data } = await first.call("organization")
  const headers = { "If-None-Match": tag }
  assert.ok(tag)
  assert.deepEqual(await first.call("organization", "GET", undefined, headers, 304), { tag, data: null })
  const other = await second.call("organization", "GET", undefined, headers)
  assert.notEqual(other.tag, tag)
  assert.equal(other.data.document.workspaces[0].id, second.workspaceId)
  await first.call(
    first.root + "/preferences",
    "PATCH",
    { example: "Update" },
    { "If-Match": '"' + data.revision + '"' }
  )
  const updated = await first.call("organization", "GET", undefined, headers)
  assert.notEqual(updated.tag, tag)
  assert.equal(updated.data.document.preferences.example, "Update")

  const calls = []

  const transport = organizationTransport(
    false,
    () => assert.fail(),
    async (path, init) => {
      const requestHeaders = new Headers(init.headers)
      calls.push(requestHeaders.get("If-None-Match"))
      requestHeaders.set("Cookie", first.cookie)

      assert.equal(path, "/api/organization")

      return fetch(sandbox + "/api/organization", { ...init, headers: requestHeaders })
    }
  )

  const session = new OrganizationSession(transport)
  const { signal } = new AbortController()
  await session.open(signal)
  const snapshot = session.snapshot()
  await session.refresh(signal)
  assert.equal(session.snapshot(), snapshot)
  await session.reload()
  assert.deepEqual(calls, [null, updated.tag, null])
})

await test("large planner pages bound rendered rows, keep selection across pages and search every draft", async (t) => {
  const { root, workspaceId, call, cookie } = await agency()

  const append = Array.from({ length: 55 }, (_, i) =>
    createPost("Text", workspaceId, "Local bulletin " + (i + 1), "News for our neighbourhood")
  )

  await call(root + "/posts", "PATCH", { append }, { "If-Match": '"1"' })
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())

  const page = await browser.newPage({
    baseURL: sandbox,
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce"
  })

  const [name, value] = cookie.split("=")
  await page.context().addCookies([{ name, value, url: sandbox }])
  await page.goto("/" + catalog["02.07"].path, { waitUntil: "domcontentloaded" })
  const rows = page.locator("tbody tr")
  const button = (name) => page.getByRole("button", { name, exact: true })
  const select = (id) => page.getByRole("checkbox", { name: "Select Local bulletin " + id, exact: true })
  await expect(rows).toHaveCount(24, { timeout: 30000 })
  await select(1).check()
  await button("Next page").press("Enter")
  await select(26).check()
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible()
  await capture(page, "02.07-cross-page")
  await button("Next page").press("Enter")
  await expect(rows).toHaveCount(7)
  await expect(button("Next page")).toBeDisabled()
  await button("Previous page").press("Enter")
  await expect(select(26)).toBeChecked()
  await button("Previous page").click()
  await expect(select(1)).toBeChecked()
  await button("Next page").click()
  await page.getByLabel("Search posts", { exact: true }).fill("bulletin 55")
  await expect(rows).toHaveCount(1)
  await expect(select(55)).toBeVisible()
  await expect(button("Next page")).toHaveCount(0)
  await expect(page.getByText("2 selected", { exact: true })).toHaveCount(0)
  await capture(page, "02.07-filtered")
  await page.getByLabel("Search posts", { exact: true }).clear()
  await expect(select(1)).toBeChecked()
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible()
  await page.keyboard.press("Control+k")
  const search = page.getByLabel("Search pages and work")
  const dialog = page.getByRole("dialog")
  await search.fill("Local bulletin")
  const hits = dialog.getByRole("option").filter({ hasText: /^Local bulletin \d/ })
  await expect(hits).toHaveCount(24)
  await dialog.getByRole("option", { name: /Next results/ }).click()
  await expect(hits).toHaveCount(24)
  await expect(dialog.getByText("Local bulletin 25", { exact: true })).toBeVisible()
  await expect(search).toBeFocused()
  await expect(hits.first()).toHaveAttribute("aria-selected", "true")
  await capture(page, "01.06-paged")
  await page.keyboard.press("ArrowDown")
  await expect(hits.nth(1)).toHaveAttribute("aria-selected", "true")
  await dialog.getByRole("option", { name: /Next results/ }).click()
  await expect(hits).toHaveCount(7)
  await expect(dialog.getByRole("option", { name: /Next results/ })).toHaveCount(0)
  await dialog.getByRole("option", { name: /Previous results/ }).click()
  await expect(hits).toHaveCount(24)
  await expect(search).toBeFocused()
  await search.fill("Local bulletin 55")
  await expect(hits).toHaveCount(1)
  await search.press("Enter")
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Local bulletin 55")
})

await test("search finds late matches and rebuilds its index within the current membership scope", (t) => {
  const data = emptyOrganization("Busy agency")
  data.workspaces = Array.from({ length: 50 }, (_, i) => newWorkspace("Studio " + i))
  data.posts = Array.from({ length: 5000 }, (_, i) =>
    createPost("Text", data.workspaces[i % 50].id, "Café notice " + i, "A".repeat(500))
  )
  const last = data.posts.at(-1)
  last.variants.LinkedIn = "Unique café reopening"
  const start = performance.now()
  const records = searchEntries(data)
  const indexed = performance.now()
  assert.equal(matchingEntries(records, "notice").length, 5000)
  assert.equal(matchingEntries(records, "cafe reopening")[0].post.id, last.id)
  assert.equal(matchingEntries(records, "cafe notice 4999")[0].post.id, last.id)
  t.diagnostic(
    `5,000 posts in 50 workspaces. Index ${(indexed - start).toFixed(1)} ms, three queries ${(performance.now() - indexed).toFixed(1)} ms.`
  )
  const session = { role: "Member", access: "Editor", workspaceId: data.workspaces[0].id }
  const scoped = searchEntries(data, session)
  assert.equal(matchingEntries(scoped, "notice").length, 100)
  assert.equal(matchingEntries(scoped, "reopening").length, 0)
})
