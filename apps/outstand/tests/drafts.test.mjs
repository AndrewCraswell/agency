import assert from "node:assert/strict"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { canAutosave, independentDraft, recoverDraft, draftConflict } from "../src/application/draftRecovery.ts"
import catalog from "../src/catalog.json" with { type: "json" }
import { createPost, updatePost } from "../src/domain/posts.ts"
import { readTarget, targetFor } from "../src/shell/recordLocation.ts"
import { agency } from "./lifecycleSandbox.mjs"
import { capture, requireSandbox, sandbox as baseURL } from "./view.mjs"

await requireSandbox()

const path = (id) => "/" + catalog[id].path
const button = (p, name) => p.getByRole("button", { name, exact: true }).first()
const caption = (p) => p.getByLabel("Shared caption")
const title = (p) => p.getByLabel("Title", { exact: true })
const saved = async (p) => expect(button(p, "Save draft")).toHaveText("Saved", { timeout: 15000 })
const documentFor = async (p) => (await (await p.request.get("/api/organization")).json()).document

async function desktop(t) {
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" })
  const page = await context.newPage()
  const errors = []
  page.on("pageerror", (err) => errors.push(err.message))
  t.after(() => assert.deepEqual(errors, []))
  page.setDefaultTimeout(20000)

  return page
}

async function open(page, id, search = "") {
  await page.goto(path(id) + search, { waitUntil: "domcontentloaded" })
  await page.locator('[data-page="' + id + '"]').waitFor({ timeout: 45000 })
  await page.evaluate(() => document.fonts.ready)
}

async function linked(page, key) {
  await page.waitForURL((url) => url.searchParams.has(key))

  return new URL(page.url()).searchParams.get(key)
}

await test("restoring a revision recreates complete editable content with no approvals, campaign or delivery state", () => {
  for (const format of ["Article", "Social"]) {
    const source = {
      ...createPost(format, "workspace", "Spring", "Earlier wording"),
      labels: ["opening"],
      accountIds: ["old-account"],
      asset: "coffee",
      alt: "Coffee",
      gallery: ["milk"],
      channelMedia: { Instagram: [{ asset: "brew", alt: "Cold brew" }] },
      instagramCrops: { brew: { x: 40, y: 55, zoom: 120 } },
      variants:
        format === "Article"
          ? { blogId: "old", author: "Editor", slug: "spring", tags: "Spring", seoTitle: "Opening" }
          : { LinkedIn: "Original LinkedIn", firstComment: "Earlier comment", "firstComment-Instagram": "More" },
      date: "2031-02-03",
      status: "Published",
      reviewRound: "previous",
      scheduleAfterApproval: true
    }

    const w = { posts: [source] }

    const edited = updatePost(w, {
      ...createPost(format, source.workspaceId, "Updated", "Later wording"),
      id: source.id,
      video: true,
      variants: { videoSrc: "movie.mp4" }
    })

    const copy = independentDraft(edited.history[0])
    assert.notEqual(copy.id, source.id)
    assert.equal(copy.status, "Draft")
    assert.equal(copy.date, "")
    assert.equal(copy.revision, 1)
    assert.deepEqual(copy.history, [])

    for (const k of [
      "body",
      "title",
      "format",
      "asset",
      "alt",
      "accountIds",
      "labels",
      "variants",
      "gallery",
      "channelMedia",
      "instagramCrops",
      "channels",
      "video"
    ]) {
      assert.deepEqual(copy[k], source[k])
    }

    assert.equal(copy.scheduleAfterApproval, undefined)
    assert.equal(copy.reviewRound, undefined)
    copy.variants.title = "New"
    assert.equal(edited.history[0].variants.title, undefined)
  }
})

await test("scratch edits never schedule, request review, or carry receipts into a copy", () => {
  const base = createPost("Text", "workspace", "Spring", "Opening hours")
  assert.equal(draftConflict({ post: base, base }, undefined), true)
  assert.equal(draftConflict({ post: base }, undefined), false)
  assert.equal(draftConflict({ post: base, base }, { ...base, title: "New title" }), true)
  assert.equal(canAutosave({ post: base }), true)

  for (const status of ["Scheduled", "In review", "Approved", "Published", "On hold", "Changes requested"]) {
    const previous = { ...base, status }
    assert.equal(canAutosave({ post: previous }), false)
    assert.equal(canAutosave({ post: base, base: previous }), false)
  }

  assert.equal(canAutosave({ post: { ...base, body: " " } }), false)

  const source = {
    ...base,
    status: "Scheduled",
    date: "2030-01-01T11:00",
    delivery: {},
    reviewRound: "r",
    scheduleAfterApproval: true,
    comments: [],
    reviewEmails: ["member@example.test"]
  }

  const copy = independentDraft(source)
  assert.notEqual(copy.id, base.id)
  assert.equal(copy.status, "Draft")
  assert.equal(copy.date, "")
  assert.equal(copy.delivery, undefined)
  assert.equal(copy.reviewRound, undefined)
  assert.equal(copy.comments, undefined)
  assert.equal(copy.reviewEmails, undefined)
  const submitted = { ...base, revision: 2, history: [{ ...base, body: "earlier" }] }
  const latest = { ...base, body: "later" }
  const result = recoverDraft({ post: latest, submitted }, submitted)
  assert.equal(result.post.body, "later")
  assert.equal(result.base.revision, 2)
  assert.equal(recoverDraft({ post: base, submitted }, submitted), undefined)
})

await test("a signed-in article survives a browser restart and remains private to its author", async (t) => {
  const page = await desktop(t)
  const { cookie } = await agency()
  const [name, value] = cookie.split("=")
  await page.context().addCookies([{ name, value, url: baseURL }])
  await open(page, "02.01")
  await button(page, "New post").click()
  await button(page, "Blog article").press("Enter")
  const id = await linked(page, "post")
  const heading = "A field guide to our new location"
  await title(page).fill(heading)
  await expect(title(page)).toHaveValue(heading)
  const storageState = await page.context().storageState()
  await page.context().close()

  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const settings = { baseURL, viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" }
  const different = await browser.newPage({ ...settings, storageState: { ...storageState, cookies: [] } })
  await open(different, "02.01")
  await button(different, "New post").click()
  await button(different, "Blog article").waitFor()
  await expect(different.getByText(heading)).toHaveCount(0)
  await different.close()

  const restored = await browser.newPage({ ...settings, storageState })
  await open(restored, "02.01")
  await button(restored, "New post").click()
  const resume = restored.getByRole("button", { name: new RegExp(heading + ".*Resume") })
  await resume.waitFor()
  await capture(restored, "04.02-restart")
  await restored.getByRole("button", { name: /Discard edits to A field guide/ }).press("Enter")
  await button(restored, "Keep").waitFor()
  await capture(restored, "04.02-confirm-discard")
  await button(restored, "Keep").click()
  await resume.press("Enter")
  assert.equal(await linked(restored, "post"), id)
  await expect(title(restored)).toHaveValue(heading)
  await capture(restored, "04.03-recovered")
  await restored.getByText(/Recovered your edits from this device/).waitFor()
  assert.equal((await documentFor(restored)).posts.length, 0)

  await restored.getByRole("textbox", { name: "Article body" }).fill("Our new location opens in spring.")
  await saved(restored)
  const post = (await documentFor(restored)).posts.find((p) => p.id === id)
  assert.equal(post.status, "Draft")
  assert.equal(post.format, "Article")
  assert.equal(
    await restored.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith("outstand:draft:"))),
    false
  )
})

await test("discard removes only the selected working copy and ignores invalid or expired records", async (t) => {
  const page = await desktop(t)
  await open(page, "02.01")
  await button(page, "New post").click()
  await button(page, "Text post").click()
  await caption(page).fill("Unsynced notes")
  await page.evaluate(() => {
    const current = Object.keys(localStorage).find((key) => key.startsWith("outstand:draft:"))
    const prefix = current.slice(0, current.lastIndexOf(":", current.lastIndexOf(":") - 1) + 1)
    localStorage.setItem(prefix + "1:expired", localStorage.getItem(current))
    localStorage.setItem(prefix + Date.now() + ":corrupt", "{")
  })
  const other = await page.context().newPage()
  await page.close()
  await open(other, "02.01")
  await button(other, "New post").click()
  await other.getByRole("button", { name: /Discard edits to Unsynced notes/ }).click()
  await button(other, "Discard edits").press("Enter")
  await expect(other.getByText("Continue on this device")).toHaveCount(0)
  await other.reload()
  await button(other, "New post").click()
  await button(other, "Text post").waitFor()
  await expect(other.getByText("Unsynced notes")).toHaveCount(0)
  assert.equal(await other.evaluate(() => Object.keys(localStorage).some((key) => key.endsWith(":expired"))), false)
})

await test("blocked browser storage warns the author and still allows a workspace save", async (t) => {
  const page = await desktop(t)
  await page.addInitScript(() => {
    const local = Storage.prototype.setItem.bind(localStorage)
    const tab = Storage.prototype.setItem.bind(sessionStorage)
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("outstand:draft:")) {
        throw new DOMException("Storage is full", "QuotaExceededError")
      }

      const store = this === localStorage ? local : tab
      store(key, value)
    }
  })
  await open(page, "02.01")
  await button(page, "New post").click()
  await button(page, "Text post").click()
  await caption(page).fill("Almost ready")
  await page.getByText(/couldn’t back up these edits/).waitFor()
  await capture(page, "03.03-storage")
  await title(page).fill("Market day")
  await saved(page)
  await expect(page.getByText(/couldn’t back up these edits/)).toHaveCount(0)
})

await test("record parameters are exclusive and destination context only follows compatible routes", () => {
  const target = { post: "p", channel: "Instagram", attempt: "a" }
  assert.deepEqual(readTarget("06.05", target), { target })
  assert.deepEqual(targetFor("06.04", target), { post: "p" })
  assert.equal(targetFor("02.01", target), undefined)

  for (const search of [
    { post: " " },
    { post: "p", report: "r" },
    { conversation: "c" },
    { attempt: "a" },
    { post: ["p", "q"] },
    target
  ]) {
    assert.equal(readTarget("03.01", search).invalid, true)
  }
})

await test("incomplete and offline drafts survive navigation and refresh, then sync to D1", async (t) => {
  const page = await desktop(t)
  await open(page, "02.01")
  await button(page, "New post").click()
  await button(page, "Text post").click()
  const id = await linked(page, "post")
  await caption(page).fill("Morning hours from next week")
  await button(page, "Back").click()
  await button(page, "New post").click()
  const resume = page.getByRole("button", { name: /^Morning hours from next week.*Resume$/ })
  await resume.waitFor()
  await capture(page, "04.02-resume")
  await resume.press("Enter")
  assert.equal(await linked(page, "post"), id)
  await page.reload({ waitUntil: "domcontentloaded" })
  await expect(caption(page)).toHaveValue("Morning hours from next week", { timeout: 20000 })
  await capture(page, "03.03-restored")
  assert.equal(
    (await documentFor(page)).posts.some((p) => p.id === id),
    false
  )
  await page.context().setOffline(true)
  await title(page).fill("New weekday hours")
  await page.getByText(/Offline. Your draft/).waitFor()
  await capture(page, "03.03-offline")
  await page.context().setOffline(false)
  await saved(page)
  const post = (await documentFor(page)).posts.find((p) => p.id === id)
  assert.equal(post.status, "Draft")
  assert.equal(post.body, "Morning hours from next week")
  await page.reload({ waitUntil: "domcontentloaded" })
  await expect(title(page)).toHaveValue(post.title, { timeout: 20000 })
  await saved(page)
  await capture(page, "03.03-saved")
})

await test("typing during a pending autosave survives its acknowledgement and a conflicting tab can fork safely", async (t) => {
  const page = await desktop(t)
  await open(page, "02.01")
  await button(page, "New post").click()
  await button(page, "Text post").click()
  const id = await linked(page, "post")
  const hold = Promise.withResolvers()
  const sent = Promise.withResolvers()
  await page.route("**/api/organizations/**", async (route) => {
    if (route.request().method() === "PATCH") {
      sent.resolve()
      await hold.promise
    }

    await route.continue()
  })
  await title(page).fill("Store hours")
  await caption(page).fill("First edit")
  await sent.promise
  await caption(page).fill("Second edit")
  hold.resolve()
  await saved(page)
  assert.equal((await documentFor(page)).posts.find((p) => p.id === id).body, "Second edit")
  const other = await page.context().newPage()
  await open(other, "03.03", "?post=" + id)
  await caption(other).fill("New version from another tab")
  await saved(other)
  await caption(page).fill("Keep my private edits")
  await button(page, "Save draft").click()
  await button(page, "Save as new draft").waitFor()
  await capture(page, "03.03-conflict")
  await button(page, "Save as new draft").click()
  await page.waitForURL((url) => url.searchParams.has("post") && url.searchParams.get("post") !== id)
  const copy = await linked(page, "post")
  await saved(page)
  const { posts } = await documentFor(page)
  assert.equal(posts.find((p) => p.id === id).body, "New version from another tab")
  assert.equal(posts.find((p) => p.id === copy).body, "Keep my private edits")
  assert.equal(posts.find((p) => p.id === copy).status, "Draft")
})

await test("a failed autosave retries once, then the next edit can sync from the planner", async (t) => {
  const page = await desktop(t)
  await open(page, "02.01")
  await button(page, "New post").click()
  await button(page, "Text post").click()
  const id = await linked(page, "post")
  let writes = 0

  await page.route("**/api/organizations/**", async (route) => {
    if (route.request().method() === "PATCH" && ++writes === 1) {
      await route.fulfill({ status: 503, json: { error: "Unavailable" } })

      return
    }

    await route.continue()
  })
  await title(page).fill("Holiday hours")
  await caption(page).fill("Closed Monday")
  await button(page, "Retry save").waitFor()
  assert.equal(
    (await documentFor(page)).posts.some((p) => p.id === id),
    false
  )
  await capture(page, "03.03-retry")
  await button(page, "Retry save").press("Enter")
  await saved(page)
  assert.equal(writes, 2)
  await caption(page).fill("Closed Tuesday")
  await button(page, "Back").click()
  await page.waitForURL("**/planner")
  await expect
    .poll(async () => (await documentFor(page)).posts.find((p) => p.id === id)?.body, { timeout: 14000 })
    .toBe("Closed Tuesday")
  assert.equal(writes, 3)
})

await test("inbox, approval and report links restore exact records without writing a shared selection", async (t) => {
  const page = await desktop(t)
  await open(page, "08.01")
  const before = await documentFor(page)
  const list = page.getByRole("region", { name: "Conversations", exact: true })
  const rows = list.locator("button[aria-current]")
  await rows.nth(1).press("Enter")
  const first = await linked(page, "conversation")
  await rows.nth(2).click()
  await page.waitForURL((url) => url.searchParams.get("conversation") !== first)
  await page.goBack()
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true")
  await page.reload({ waitUntil: "domcontentloaded" })
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true", { timeout: 20000 })
  assert.equal(await linked(page, "conversation"), first)
  await capture(page, "08.01-thread")
  await open(page, "07.01")
  const review = page.getByRole("button", { name: /^Review / }).last()
  const label = await review.getAttribute("aria-label")
  await review.click()
  const postId = await linked(page, "post")
  const post = before.posts.find((p) => p.id === postId)
  assert.equal(label, "Review " + post.title)
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.getByText(post.title, { exact: true }).first().waitFor()
  await capture(page, "07.02-review")
  await open(page, "09.07")
  const row = page.locator("tr").filter({ hasText: "View report" }).last()
  const name = await row.locator("small[title]").first().getAttribute("title")
  await button(row, "View report").click()
  const report = await linked(page, "report")
  const selected = before.reports.find((r) => r.id === report)
  assert.equal(selected.title, name)
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.locator("[data-page]").waitFor()
  assert.equal(await linked(page, "report"), report)
  const printable = page.locator('article[aria-label="Printable report"]')
  assert.equal(await printable.locator(":scope > h1").textContent(), selected.title)
  assert.equal(
    await printable.locator(":scope > header > strong").textContent(),
    before.workspaces.find((w) => w.id === selected.workspaceId).name
  )
  await capture(page, (await page.locator("[data-page]").getAttribute("data-page")) + "-linked")
  const after = await documentFor(page)
  assert.equal(after.preferences.selectedReport, before.preferences.selectedReport)
  assert.equal(after.preferences.selectedConversation, before.preferences.selectedConversation)

  for (const [id, search] of [
    ["08.01", "?conversation=missing"],
    ["09.09", "?report=missing"],
    ["07.02", "?post=missing"],
    ["03.03", "?post=p&report=r"]
  ]) {
    await open(page, id, search)
    await page.getByText("This link is unavailable").waitFor()
    assert.equal(await page.getByText(post.title, { exact: true }).count(), 0)
  }

  await capture(page, "03.03-unavailable")
  await button(page, "Go to Today").press("Enter")
  await page.waitForURL("**/today")
})
