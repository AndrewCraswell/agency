import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { scopeHeaders } from "../src/adapters/scope.ts"
import { capture, requireSandbox, sandbox } from "./view.mjs"

await requireSandbox()

const workspace = "Cedar Press"
const channels = ["LinkedIn", "X"]
const title = "Saturday story hour"
const caption = "Join us on Saturdays for stories and crafts."
const timezoneId = "UTC"
const worker = expect.configure({ timeout: 20000 })
const button = (page, name) => page.getByRole("button", { name, exact: true })

async function organization(page) {
  const response = await page.request.get("/api/organization")
  assert.equal(response.status(), 200)

  return response.json()
}

function simulator(page, session) {
  const headers = {
    origin: sandbox,
    ...scopeHeaders(session),
    "X-Outstand-Local": "simulate",
    "Content-Type": "application/json"
  }

  async function call(path, method = "GET", data, status = 200) {
    const response = await page.request.fetch("/api/local/" + path, { method, headers, data, maxRedirects: 0 })
    assert.equal(response.status(), status, method + " " + path + " returned " + response.status())

    return response.json()
  }

  return {
    run: () => call("delivery-runs", "POST"),
    deliveries: async (post) => (await call("deliveries?post=" + post)).deliveries,
    comment: (data) => call("inbox", "POST", data, 202),
    measure: (data) => call("events", "POST", { topic: "metrics", ...data }, 202),
    receipts: async () => (await call("replies")).receipts
  }
}

async function signUp(page) {
  await page.goto("/register", { waitUntil: "domcontentloaded" })
  await button(page, "Create account").waitFor({ timeout: 60000 })
  await page.getByLabel("Name", { exact: true }).fill("Tess Lopez")
  await page.getByLabel("Email").fill(randomUUID() + "@example.test")
  await page.getByLabel("Password").fill(randomUUID())
  await button(page, "Create account").click()
  await page.waitForURL("**/setup")
  await page.getByRole("textbox", { name: "Organization" }).fill("Cedar Studio")
  await page.getByRole("textbox", { name: "Workspace" }).fill(workspace)
  await button(page, "Continue").click()
  await button(page, "Save brand kit").click()
  await page.getByRole("heading", { name: "Connect your accounts" }).waitFor()
  await expect.poll(async () => (await organization(page)).document.workspaces.map((w) => w.name)).toEqual([workspace])
  const { session, document } = await organization(page)
  assert.ok(session.organizationId)
  assert.equal(session.role, "Owner")

  for (const resource of ["accounts", "posts", "conversations", "metrics", "reports"]) {
    assert.deepEqual(document[resource], [], resource)
  }

  return { local: simulator(page, session), workspaceId: document.workspaces[0].id }
}

async function setWorkspaceTimeZone(page, workspaceId) {
  // Match the browser and workspace clocks, including during repeated daylight saving hours.
  const { session, revision } = await organization(page)

  const response = await page.request.patch("/api/organizations/" + session.organizationId, {
    headers: { origin: sandbox, ...scopeHeaders(session), "If-Match": '"' + revision + '"' },
    data: { preferences: { [workspaceId + "Scheduling time zone"]: timezoneId } }
  })

  assert.equal(response.status(), 200)
}

async function connect(page, guest, workspaceId) {
  await button(page, "Show more platforms").click()

  for (const name of channels) {
    await page.getByRole("checkbox", { name, exact: true }).check()
  }

  await capture(page, "01-accounts")
  await button(page, "Create link").click()
  const link = await page.getByRole("link", { name: "Preview portal" }).getAttribute("href")
  assert.equal(new URL(link).origin, sandbox)
  await guest.goto(link)
  await guest.getByText("0 of 2 connected").waitFor()
  await capture(guest, "02-portal")

  for (const name of channels) {
    await button(guest, "Connect " + name).click()
    await button(guest, "Preview connection").click()

    if (name === "LinkedIn") {
      await guest.getByText("1 of 2 connected").waitFor()
    }
  }

  await guest.getByRole("heading", { name: workspace + "’s accounts are connected" }).waitFor()
  await capture(guest, "03-connected")
  await setWorkspaceTimeZone(page, workspaceId)
  await page.reload()
  const { accounts, preferences } = (await organization(page)).document
  assert.equal(preferences[workspaceId + "Scheduling time zone"], timezoneId)
  assert.deepEqual(accounts.map((a) => a.platform).sort(), channels)
  assert.ok(accounts.every((a) => a.workspaceId === workspaceId && a.state === "Connected"))

  return accounts
}

async function savedPost(page, status) {
  await expect.poll(async () => (await organization(page)).document.posts.map((p) => p.status)).toEqual([status])

  return (await organization(page)).document.posts[0]
}

async function approve(page, workspaceId) {
  await button(page, "Continue to drafts").click()
  await button(page, "Text post").click()
  await button(page.locator("footer"), "Create draft").click()
  await page.getByLabel("Title", { exact: true }).fill(title)
  await page.getByLabel("Shared caption").fill(caption)
  await capture(page, "04-compose")
  await button(page, "Send for review").click()
  await button(page, "Start review").click()
  const review = await savedPost(page, "In review")
  assert.equal(review.workspaceId, workspaceId)
  assert.equal(review.title, title)
  assert.equal(review.body, caption)
  assert.ok(review.reviewRound)
  assert.deepEqual(review.channels.toSorted(), channels)
  await page.waitForURL((url) => url.pathname === "/approvals/internal-approval-queue")
  await capture(page, "05-review")
  const queue = page.url()
  await button(page, "Approve 2 versions").click()
  const approved = await savedPost(page, "Approved")
  assert.equal(approved.reviewRound, review.reviewRound)
  const saved = await page.context().newPage()
  await saved.goto(queue)
  await saved.getByText(/Outstand simulates publishing/).waitFor()
  await capture(saved, "05-approved")
  await saved.close()

  return approved
}

async function publish(page, local, post, accounts) {
  assert.deepEqual(await local.deliveries(post.id), [])
  const minute = 60000
  const due = Math.ceil((Date.now() + 15000) / minute) * minute
  const date = new Date(due).toISOString().slice(0, 16)
  await page.getByLabel("Publish time").fill(date)
  await page.getByText(/Outstand simulates publishing/).waitFor()
  await capture(page, "06-schedule")
  await button(page, "Schedule post").click()
  await page.waitForURL("**/planner")
  const scheduled = await savedPost(page, "Scheduled")
  assert.equal(scheduled.date, date)
  assert.deepEqual(
    (await local.deliveries(post.id)).map((d) => d.state),
    ["pending", "pending"]
  )
  await capture(page, "07-planner")

  await expect
    .poll(
      async () => {
        if (Date.now() >= due) {
          await local.run()
        }

        return (await organization(page)).document.posts[0].status
      },
      { timeout: 95000, intervals: [Math.max(1000, due - Date.now()), 1000, 2000] }
    )
    .toBe("Published")
  const [published] = (await organization(page)).document.posts
  assert.equal(published.id, post.id)
  const deliveries = await local.deliveries(post.id)
  assert.deepEqual(
    deliveries.map((d) => d.state),
    ["published", "published"]
  )

  for (const account of accounts) {
    const delivery = deliveries.find((d) => d.accountId === account.id)
    assert.ok(delivery?.platformPostId)
    assert.equal(delivery.request.body.platforms[0].accountId, account.id)
    assert.equal(delivery.request.body.content, caption)
  }

  return { published, deliveries }
}

async function engage(page, local, post, accounts, deliveries) {
  const { workspaceId } = post
  const accountId = accounts.find((a) => a.platform === "LinkedIn").id
  const delivery = deliveries.find((d) => d.accountId === accountId)
  const question = "When do the stories start?"
  const reply = "Join us at ten every Saturday."

  const comment = {
    id: accountId + ":" + delivery.platformPostId + ":first",
    from: { name: "Harper" },
    createdTime: new Date().toISOString(),
    platform: "linkedin",
    message: question
  }

  assert.equal((await local.comment({ workspaceId, accountId, post: post.id, comments: [comment] })).accepted, 1)
  await worker
    .poll(async () => {
      await local.run()

      return (await organization(page)).document.conversations.length
    })
    .toBe(1)
  const [chat] = (await organization(page)).document.conversations
  assert.equal(chat.post, post.id)
  assert.equal(chat.accountId, accountId)
  assert.equal(chat.body, question)
  await page.goto("/inbox")
  await page.getByRole("textbox", { name: "Reply", exact: true }).fill(reply)
  await page.getByRole("checkbox", { name: "Mark as done" }).check()
  await button(page, "Review draft").click()
  await expect(page.getByLabel("Reply draft")).toHaveValue(reply)
  await capture(page, "08-reply")
  await button(page, "Send test reply").click()
  await worker
    .poll(async () => {
      await local.run()

      return (await local.receipts()).map((r) => r.thread)
    })
    .toEqual([chat.id])
  const [saved] = (await organization(page)).document.conversations
  assert.equal(saved.state, "Done")
  assert.deepEqual(
    saved.followUps.map((m) => m.body),
    [reply]
  )
}

async function report(page, local, post, accounts) {
  const { workspaceId } = post

  for (const account of accounts) {
    await local.measure({
      workspaceId,
      post: post.id,
      accountId: account.id,
      channel: account.platform,
      dailyReach: { [post.date.slice(0, 10)]: account.platform === "LinkedIn" ? 120 : 30 },
      observedAt: new Date().toISOString(),
      engagements: 10,
      followers: 4,
      clicks: 2
    })
  }

  await worker
    .poll(async () => {
      await local.run()

      return (await organization(page)).document.metrics.map((m) => m.reach).toSorted((a, b) => a - b)
    })
    .toEqual([30, 120])
  await page.goto("/analytics")
  await page
    .getByText(/measured posts?/)
    .first()
    .waitFor()
  await capture(page, "09-analytics")
  await button(page, "Reports").click()
  await button(page, "New report").first().click()
  await button(page, "Create draft").click()
  const name = "Cedar Press monthly report"
  await page.getByLabel("Report title").fill(name)
  await page.getByLabel("Next steps").fill("Share a reading list before the next session.")
  await button(page, "Save report").click()
  await page.getByRole("heading", { name }).waitFor()
  await capture(page, "10-report")
  const { reports } = (await organization(page)).document
  assert.equal(reports.length, 1)
  const [report] = reports
  assert.equal(report.workspaceId, workspaceId)
  assert.equal(report.title, name)
  assert.equal(report.snapshot.reach, 150)
  assert.deepEqual(report.snapshot.channels.map((row) => row.name).toSorted(), channels)
  assert.equal(report.snapshot.engagements, 20)
  assert.equal(report.snapshot.delivery.published, 1)
  assert.deepEqual(
    report.snapshot.topPosts.map((p) => p.title),
    [title]
  )
}

await test("a new agency connects two accounts, publishes an approved post, answers a comment and saves a report", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const options = { baseURL: sandbox, timezoneId, viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" }
  const owner = await browser.newContext(options)
  const page = await owner.newPage()
  const guest = await browser.newPage(options)
  owner.setDefaultTimeout(20000)
  owner.setDefaultNavigationTimeout(60000)
  guest.setDefaultTimeout(20000)
  guest.setDefaultNavigationTimeout(60000)
  const errors = []

  for (const client of [page, guest]) {
    client.on("pageerror", (error) => errors.push(error.message))
  }

  const { local, workspaceId } = await signUp(page)
  const accounts = await connect(page, guest, workspaceId)
  const approved = await approve(page, workspaceId)
  const { published, deliveries } = await publish(page, local, approved, accounts)
  await engage(page, local, published, accounts, deliveries)
  await report(page, local, published, accounts)
  assert.deepEqual(errors, [])
})
