import assert from "node:assert/strict"
import { test } from "node:test"
import { refreshAnalytics } from "../src/adapters/server/analytics.server.ts"
import { readSample, seedAnalytics } from "../src/adapters/server/sampleAnalytics.server.ts"
import { demoSeed } from "../src/adapters/server/seed.server.ts"
import { workspaceQueries } from "../src/application/workspaceQueries.ts"
import { coverage, measurements, freshness, observationFile } from "../src/domain/analytics.ts"
import { applyAnalytics } from "../src/domain/measurements.ts"
import { emptyOrganization, organizationSchema } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"
import { totals, dailyReach } from "../src/domain/reports.ts"
import { measurementPeriod } from "../src/domain/reportSnapshot.ts"

function fixture() {
  const w = emptyOrganization("Analyst")
  const workspace = newWorkspace("Sample Organization")
  const post = createPost("Text", workspace.id, "News", "Local example")
  post.status = "Published"
  post.date = "2025-03-01T10:00"
  w.workspaces.push(workspace)
  w.posts.push(post)

  const row = {
    workspaceId: workspace.id,
    post: post.id,
    channel: "LinkedIn",
    observedAt: "2025-03-07T12:00:00Z",
    dailyReach: { "2025-03-01": 120, "2025-03-02": 30 },
    impressions: 400,
    engagements: 15,
    clicks: 8,
    followers: 1024,
    boost: { dailyReach: { "2025-03-02": 20 }, spendUsd: 5.5 }
  }

  return { w, row }
}

const now = new Date("2025-03-09T12:00:00Z")
const file = (rows) => ({ source: "file", rows, revision: 0 })

await test("only the confirmed channel of the current version can contribute to a partial post's results", () => {
  const { w, row } = fixture()
  const [post] = w.posts
  post.status = "Scheduled"
  post.delivery = {
    LinkedIn: { revision: post.revision, status: "Published" },
    X: { revision: post.revision, status: "Failed" }
  }
  const foreign = { ...row, workspaceId: "other" }
  const failed = { ...row, channel: "X" }
  const rows = [row, foreign, failed]
  assert.deepEqual(measurementPeriod(w.posts, rows).metrics, [row])
  assert.deepEqual(coverage(w, [foreign, failed]), { eligible: 1, covered: 0 })
  assert.match(applyAnalytics(w, file([failed]), now, readSample).error, /published post/)
  assert.equal(applyAnalytics(w, file([row]), now, readSample).document.metrics.length, 1)
  post.revision++
  assert.deepEqual(measurementPeriod(w.posts, rows).metrics, [])
  assert.equal(coverage(w, rows).eligible, 0)
  assert.match(applyAnalytics(w, file([row]), now, readSample).error, /published post/)
})

await test("imports deduplicate post and channel, keep zero distinct from absent and retain newer results", () => {
  const { w, row } = fixture()
  const older = { ...row, observedAt: "2025-03-03T00:00:00Z", dailyReach: { "2025-03-01": 0 }, boost: null }
  const first = applyAnalytics(w, file([older, row, row]), now, readSample).document
  assert.equal(first.metrics.length, 1)
  assert.equal(first.metrics[0].reach, 150)
  assert.equal(first.metrics[0].boost.dailyReach["2025-03-02"], 20)
  assert.equal(first.metrics[0].importedAt, now.toISOString())
  assert.equal(w.metrics.length, 0)
  assert.deepEqual(dailyReach(first.metrics, "March 2025").slice(0, 3), [120, 30, null])
  assert.deepEqual(applyAnalytics(first, file([older]), now, readSample).document, first)
  const newer = { ...row, observedAt: "2025-03-08T00:00:00Z", dailyReach: { ...row.dailyReach, "2025-03-03": 0 } }
  assert.match(applyAnalytics(w, file([newer, row, { ...row, engagements: 42 }]), now, readSample).error, /disagree/)
  const updated = applyAnalytics(first, file([newer]), now, readSample).document
  assert.equal(updated.metrics[0].id, first.metrics[0].id)
  assert.equal(dailyReach(updated.metrics, "March 2025")[2], 0)
  assert.equal(freshness(updated.metrics).lastImport.toISOString(), now.toISOString())
  assert.deepEqual(measurements.parse(JSON.parse(observationFile(updated.metrics))), [newer])
  assert.deepEqual(organizationSchema.parse(updated), updated)
})

await test("rejects conflicting observations, unrelated posts, invalid days and unsafe paid reach atomically", () => {
  const { w, row } = fixture()

  for (const patch of [
    { engagements: 12 },
    { workspaceId: "elsewhere" },
    { post: "unknown" },
    { channel: "Facebook" },
    { observedAt: "2025-03-14T10:00:00Z" },
    { dailyReach: { "2025-02-01": 42 } },
    { dailyReach: { "2025-03-08": 100 } },
    { boost: { dailyReach: { "2025-03-02": 31 }, spendUsd: 12 } },
    { clicks: -1 },
    { dailyReach: {} },
    { impressions: 5 }
  ]) {
    assert.ok(applyAnalytics(w, file([row, { ...row, ...patch }]), now, readSample).error)
    assert.equal(w.metrics.length, 0)
  }

  assert.ok(applyAnalytics(w, { ...file([row]), workspaceId: "other" }, now, readSample).error)
  w.posts[0].status = "Draft"
  assert.ok(applyAnalytics(w, file([row]), now, readSample).error)
})

await test("new samples have report data at the start of a month without future publications", () => {
  for (const start of ["2027-01-01T00:00", "2027-02-01T00:01", "2028-03-01T07:00"]) {
    for (const agency of [false, true]) {
      const sample = demoSeed(agency, new Date(start))

      for (const { id } of sample.workspaces) {
        const { reportMetrics, posts } = workspaceQueries(sample, id)
        assert.ok(reportMetrics.length > 0, start)
        assert.ok(
          posts.filter((post) => post.status === "Published").every((post) => post.date <= start),
          start
        )
      }
    }
  }
})

await test("sample refresh restores missing rows, skips later user-created posts and leaves file results intact", () => {
  const { w, row } = fixture()
  seedAnalytics(w, new Map(), now)
  const imported = applyAnalytics(w, file([row]), now, readSample).document
  const userPost = { ...w.posts[0], id: "another" }
  imported.posts.push(userPost)
  imported.metrics = imported.metrics.filter((m) => m.source === "file")
  const refreshed = applyAnalytics(imported, { source: "sample", revision: 0 }, now, readSample).document
  assert.equal(refreshed.metrics.length, 2)
  assert.deepEqual(
    refreshed.metrics.find((m) => m.channel === "LinkedIn"),
    imported.metrics[0]
  )
  assert.ok(refreshed.metrics.every((m) => m.post === row.post))
})

await test("followers use the latest observation per workspace and channel regardless of import order", () => {
  const { row } = fixture()
  const old = { ...row, observedAt: "2025-01-01T00:00:00Z", followers: 400 }
  const other = { ...row, channel: "X", followers: 80 }
  assert.equal(totals([row, old, other]).followers, 1104)
  assert.equal(totals([old, other, row]).followers, 1104)
})

await test("local import validates payload and revision before writing, then checks storage conflicts", async () => {
  const { w, row } = fixture()
  const state = { document: w, revision: 0 }
  let writes = 0

  const store = {
    commit: async () => {
      writes++

      return writes === 1 ? 1 : null
    }
  }

  const call = (body, host = "localhost") =>
    refreshAnalytics(
      new Request("http://" + host + "/api/metric-imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      }),
      store,
      state
    )

  assert.equal((await call(file([row]), "example.com")).status, 403)
  assert.equal((await call({ ...file([row]), revision: 3 })).status, 409)
  assert.equal((await call({ ...file([row]), url: "https://example.com" })).status, 400)
  assert.equal(writes, 0)
  const result = await call(file([row]))
  assert.equal(result.status, 200)
  const saved = await result.json()
  assert.equal(saved.document.metrics.length, 1)
  state.document = saved.document
  state.revision = saved.revision
  const repeated = await call({ ...file([row]), revision: saved.revision })
  assert.equal(repeated.status, 200)
  assert.equal((await repeated.json()).revision, saved.revision)
  assert.equal(writes, 1)
  state.document = w
  state.revision = 0
  assert.equal((await call(file([row]))).status, 409)
  assert.equal(writes, 2)
})
