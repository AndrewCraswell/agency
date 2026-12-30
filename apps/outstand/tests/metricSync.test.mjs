import assert from "node:assert/strict"
import { test } from "node:test"
import { planAnalytics } from "../src/adapters/server/analyticsSync.server.ts"
import { background } from "../src/adapters/server/background.server.ts"
import { localMeasurements, readMetrics } from "../src/adapters/server/zernioMetrics.server.ts"
import { bestTime, coverage } from "../src/domain/analytics.ts"
import { applyAnalytics } from "../src/domain/measurements.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"
import { reportRecipients } from "../src/domain/reportRecipients.ts"
import { database } from "./database.mjs"

const now = new Date("2026-10-13T09:00:00Z")

const publication = {
  post: "post",
  accountId: "account",
  channel: "Instagram",
  platform: "instagram",
  platformPostId: "external",
  remoteId: "id",
  published: now.getTime() - 3600000
}

const profile = "local"
const workspaceId = "test"

await test("a signed workspace checkpoints each sync with its measurement jobs and later replaces the same channel total", async (t) => {
  const { db, sql } = database()
  t.after(() => sql.close())
  const org = "test-org"
  const workspace = newWorkspace("Example")

  const post = {
    ...createPost("Text", workspace.id, "News", "This week"),
    status: "Published",
    date: "2026-10-13T08:00",
    channels: ["Instagram"]
  }

  const account = { id: "account", workspaceId: workspace.id, platform: "Instagram", state: "Connected", name: "Local" }
  const view = emptyOrganization("Example")
  sql
    .prepare("INSERT INTO organizations VALUES(?,0,'',?)")
    .run(
      org,
      JSON.stringify({ name: view.name, displayName: view.displayName, selected: "", preferences: {}, events: [] })
    )
  sql.prepare("INSERT INTO workspaces VALUES(?,?,0,?)").run(org, workspace.id, JSON.stringify(workspace))
  sql.prepare("INSERT INTO posts VALUES(?,?,0,?)").run(org, post.id, JSON.stringify(post))
  sql.prepare("INSERT INTO channel_links VALUES(?,?,?,NULL)").run(org, workspace.id, profile)
  sql
    .prepare("INSERT INTO simulated_channels VALUES(?,?,'instagram','Instagram','connected','Local')")
    .run(account.id, profile)
  sql
    .prepare("INSERT INTO provider_accounts VALUES(?,?,?,?)")
    .run(org, workspace.id, account.id, JSON.stringify(account))
  sql.prepare("INSERT INTO publications VALUES(?,?,'publication','sample',0,?,1)").run(org, workspace.id, post.id)
  sql
    .prepare(
      "INSERT INTO deliveries VALUES(?,'delivery','publication',?,?,'sample',?,'Instagram','version','{}','published',?,null,null,'attempt',0,0,null)"
    )
    .run(org, post.id, workspace.id, account.id, publication.published)
  sql.prepare("INSERT INTO provider_receipts VALUES(?,'delivery','remote','network','{}')").run(org)

  async function run(time) {
    db.batch(await planAnalytics(db, org, time))
    await background(db, () => time)
    await background(db, () => time)
  }

  await run(now.getTime())
  await run(now.getTime())
  assert.equal(sql.prepare("SELECT count(*) n FROM observations").get().n, 1)
  await run(now.getTime() + 3600000)
  assert.equal(sql.prepare("SELECT count(*) n FROM observations").get().n, 2)
  const results = sql.prepare("SELECT data FROM metrics").all()
  assert.equal(results.length, 1)
  assert.equal(JSON.parse(results[0].data).reach, 25)
})

await test("profile history is paginated, resumes without double counting and never invents daily reach", async () => {
  const items = Array.from({ length: 56 }, (_, i) => ({
    ...publication,
    post: "post-" + i,
    platformPostId: "item-" + i
  }))

  const sync = (at, cursor) =>
    readMetrics(profile, workspaceId, items, at, cursor, localMeasurements(profile, items, at))

  const result = await sync(now)
  assert.equal(result.rows.length, 56)
  assert.deepEqual((await sync(now, result.cursor)).rows, [])
  const later = new Date(now.getTime() + 3600000)
  const next = await sync(later, result.cursor)
  assert.equal(next.rows.length, 56)
  assert.equal(next.rows[0].lifetimeReach, 25)
  assert.deepEqual(next.rows[0].dailyReach, {})
  const org = emptyOrganization("Local")
  org.posts = items.map((item) => ({
    ...createPost("Text", workspaceId, "Test", "Update"),
    id: item.post,
    date: "2026-10-13T08:00",
    status: "Published",
    channels: ["Instagram"]
  }))
  const rows = next.rows.map(({ accountId: _accountId, ...row }) => row)

  const data = applyAnalytics(
    org,
    { source: "account", workspaceId, channel: "Instagram", rows },
    later,
    () => []
  ).document

  assert.equal(data.metrics[0].reach, 25)
  assert.equal(data.metrics.length, 56)
  assert.deepEqual(coverage(data, data.metrics.slice(0, 8), "October 2026", "Instagram"), { covered: 8, eligible: 56 })
  assert.deepEqual(coverage(data, data.metrics, "September 2026"), { covered: 0, eligible: 0 })
})

await test("a change for another profile or missing values cannot be attributed to this client", async () => {
  const item = {
    profileId: profile,
    platformPostId: "external",
    accountId: "account",
    platform: "instagram",
    deleted: false,
    syncedAt: now.toISOString(),
    metrics: { reach: 50, clicks: 3, engagement: 10, follows: 2, impressions: null }
  }

  const page = [
    { ...item, profileId: "other" },
    { ...item, accountId: "other" },
    { ...item, platformPostId: "another" },
    { ...item, metrics: { ...item.metrics, reach: null } }
  ]

  const response = await readMetrics(profile, workspaceId, [publication], now, "opaque", async (url) => {
    if (new URL(url).pathname === "/v2/metrics/accounts") {
      return Response.json({
        data: [{ profileId: profile, accountId: "account", metrics: { followers: 333 } }],
        pagination: { hasMore: false, nextCursor: null }
      })
    }

    assert.equal(new URL(url).searchParams.get("changedSince"), "opaque")

    return Response.json({ data: page, pagination: { hasMore: false, nextCursor: "advance" } })
  })

  assert.deepEqual(response, { rows: [], cursor: "advance" })
})

await test("posting suggestions compare measured hours in the client’s local time", () => {
  const w = emptyOrganization("Demo")
  w.preferences[workspaceId + "Scheduling time zone"] = "America/New_York"

  for (const [i, hour] of [13, 13, 16, 16].entries()) {
    const post = createPost("Text", workspaceId, "Demo", "Test")
    post.status = "Published"
    post.date = "2026-10-0" + (i + 1) + "T" + hour + ":00:00Z"
    w.posts.push(post)
    w.metrics.push({ workspaceId, post: post.id, channel: "LinkedIn", reach: 20, engagements: hour === 13 ? 5 : 2 })
  }

  assert.deepEqual(bestTime(w, w.metrics), { hour: 9, posts: 2, rate: 0.25 })
  assert.equal(bestTime(w, w.metrics.slice(1)), undefined)
})

await test("report recipients are normalized, bounded and validated together", () => {
  assert.deepEqual(reportRecipients("team@example.test, TEAM@example.test, me@example.test"), [
    "team@example.test",
    "me@example.test"
  ])
  assert.equal(reportRecipients("one@example.test,broken"), undefined)
  assert.equal(reportRecipients("one@example.test, "), undefined)
  assert.equal(reportRecipients(Array.from({ length: 11 }, (_, i) => i + "@example.test").join(",")), undefined)
})

await test("the local test inbox captures an actual PDF once per recipient without marking a preview sent", async () => {
  const origin = "http://127.0.0.1:4137"
  const initial = await fetch(origin + "/api/organization")
  assert.equal(initial.status, 200)

  const cookie = initial.headers
    .getSetCookie()
    .find((item) => item.startsWith("outstand_demo="))
    .split(";")[0]

  const { document, revision } = await initial.json()
  const row = document.reports.find((item) => item.snapshot)
  const headers = { cookie, origin, "Content-Type": "application/json", "X-Outstand-Local": "simulate" }

  const payload = {
    id: crypto.randomUUID(),
    report: row.id,
    revision,
    pdf: true,
    recipient: "a@example.test,b@example.test"
  }

  const send = async () =>
    fetch(origin + "/api/report-test", { method: "POST", headers, body: JSON.stringify(payload) })

  const first = await send()
  assert.equal(first.status, 200, (await first.text()).slice(0, 250))
  assert.equal((await send()).status, 200)
  const { messages } = await (await fetch(origin + "/api/local/mail", { headers })).json()
  assert.equal(messages.length, 2)

  for (const item of messages) {
    const pdf = Buffer.from(item.attachment, "base64")
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-")
    assert.ok(pdf.length > 1000)
    assert.equal(item.topic, "report-preview")
  }

  const status = async (report) =>
    (
      await fetch(origin + "/api/report-links", {
        headers,
        method: "POST",
        body: JSON.stringify({ report, revision, action: "status", recipient: null })
      })
    ).json()

  const copies = (await status(row.id)).history.filter((item) => item.action.startsWith("Test copy"))
  assert.equal(copies.length, 2)
  assert.ok(copies.some((item) => item.action.includes("a@example.test")))
  const other = document.reports.find((item) => item.id !== row.id)
  assert.equal(
    (await status(other.id)).history.some((item) => item.action.startsWith("Test copy")),
    false
  )

  const latest = await (await fetch(origin + "/api/organization", { headers })).json()
  assert.equal(latest.revision, revision)
})
