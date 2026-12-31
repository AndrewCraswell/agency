import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { matchesMedia } from "../src/application/library.ts"
import { workspaceQueries } from "../src/application/workspaceQueries.ts"
import catalog from "../src/catalog.json" with { type: "json" }
import { createPost, updatePost } from "../src/domain/posts.ts"
import { captureResults, measurementPeriod } from "../src/domain/reportSnapshot.ts"
import { all, matchesConversation } from "../src/inbox/filters.ts"
import { capture, requireSandbox, sandbox } from "./view.mjs"

function largeSample() {
  const { organization } = JSON.parse(readFileSync(new URL("./visual/sample.json", import.meta.url), "utf8"))
  const w = organization.document
  w.selected = w.workspaces[0].id
  w.media = Array.from({ length: 5000 }, (_, i) => ({
    id: "image-" + i,
    workspaceId: w.selected,
    name: "Studio frame " + i,
    alt: "Behind the counter",
    src: "/art/HRNI6.jpg",
    pinned: false
  }))
  w.conversations = Array.from({ length: 3000 }, (_, i) => ({
    id: "chat-" + i,
    workspaceId: w.selected,
    name: "Reader " + i,
    body: "Is the coffee tasting open?",
    kind: "Comment",
    channel: "Instagram",
    state: "Open",
    reply: "",
    notes: []
  }))
  w.posts = []
  w.metrics = []

  for (let i = 0; i < 1440; i++) {
    const post = createPost("Text", w.selected, "Newsletter " + i, "Edition 1")
    const date = new Date(Date.UTC(2023, Math.floor(i / 30), 1 + (i % 25)))
    post.channels = ["LinkedIn"]
    post.date = date.toISOString().slice(0, 10) + "T12:00"
    post.status = "Published"
    w.posts.push(post)
    w.metrics.push({
      id: "metric-" + i,
      post: post.id,
      workspaceId: w.selected,
      channel: "LinkedIn",
      reach: 100,
      followers: 200,
      engagements: 5,
      clicks: 3
    })
  }

  return organization
}

await test("four years of results and versioned posts remain scoped and searchable", (t) => {
  const w = largeSample().document
  const start = performance.now()

  for (const [index, post] of w.posts.entries()) {
    for (let version = 2; version <= 18; version++) {
      updatePost(w, { ...w.posts[index], body: "Edition " + version })
    }

    assert.equal(w.posts[index].history.length, 15)
    assert.equal(w.posts[index].history[0].body, "Edition 17")
    assert.equal(w.posts[index].history.at(-1).body, "Edition 3")
    assert.equal(post.body, "Edition 1")
  }

  const revised = performance.now()
  const q = workspaceQueries(w)
  const periods = measurementPeriod(q.posts, q.metrics, "December 2026")
  assert.equal(periods.months.length, 48)
  assert.equal(periods.metrics.length, 30)
  assert.equal(periods.prior, "November 2026")
  const summary = captureResults(w, w.selected, "December 2026", "2027-01-02T12:00:00.000Z", "January 2023")
  assert.equal(summary.reach, 3000)
  assert.equal(summary.previous.clicks, 90)
  assert.equal(summary.priorPeriod, "January 2023")
  const measured = performance.now()
  assert.equal(q.inbox("Open").filter((c) => matchesConversation(c, all, "reader 2999", "")).length, 1)
  assert.equal(w.media.filter((m) => matchesMedia(m, "frame 4999")).length, 1)
  t.diagnostic(
    "24,480 edits " +
      Math.round(revised - start) +
      " ms, 48-month comparison " +
      Math.round(measured - revised) +
      " ms, inbox and media search " +
      Math.round(performance.now() - measured) +
      " ms"
  )
})

await test("large media and inbox views page the rendered rows and still find the last record", async (t) => {
  await requireSandbox()
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())

  const page = await browser.newPage({
    baseURL: sandbox,
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce"
  })

  const data = largeSample()
  await page.route("**/api/organization", (route) => route.fulfill({ json: data }))
  const button = (name) => page.getByRole("button", { name, exact: true })

  for (const [id, label, query, count] of [
    ["10.04", "Search media", "Studio frame 4999", 5000],
    ["08.01", "Search conversations", "Reader 2999", 3000]
  ]) {
    const start = performance.now()
    await page.goto("/" + catalog[id].path, { waitUntil: "domcontentloaded" })
    const search = page.getByLabel(label, { exact: true })
    const pager = page.getByRole("navigation", { name: id === "10.04" ? "Media pages" : "Conversation pages" })
    await expect(pager).toContainText("1–24 of " + count, { timeout: 30000 })
    const visible = id === "10.04" ? page.getByRole("article") : page.getByRole("button", { name: /Reader \d+/ })
    await expect(visible).toHaveCount(24)
    await button("Next page").press("Enter")
    await expect(pager).toContainText("25–48 of " + count)
    await capture(page, id + "-large")

    if (id === "08.01") {
      await page.setViewportSize({ width: 900, height: 768 })
      await button("Next page").press("Enter")
      await expect(pager).toBeVisible()
      await expect(pager).toContainText("49–72 of 3000")
      await expect(pager.locator("output")).toBeFocused()
      await page.setViewportSize({ width: 1280, height: 900 })
    }

    const loaded = performance.now()
    await search.fill(query)
    await expect(visible).toHaveCount(1)
    await expect(visible).toContainText(query)
    await expect(pager).toHaveCount(0)
    t.diagnostic(
      label +
        " loaded and paged in " +
        Math.round(loaded - start) +
        " ms, filter to last item " +
        Math.round(performance.now() - loaded) +
        " ms"
    )
  }
})
