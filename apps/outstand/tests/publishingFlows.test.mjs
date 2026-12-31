import assert from "node:assert/strict"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import catalog from "../src/catalog.json" with { type: "json" }
import { requestReview } from "../src/domain/approval.ts"
import { newStep } from "../src/domain/approvalSteps.ts"
import { createPost } from "../src/domain/posts.ts"
import { agency } from "./lifecycleSandbox.mjs"
import { capture, sandbox } from "./view.mjs"

const button = (page, name) => page.getByRole("button", { name, exact: true }).first()

async function session(t) {
  const owner = await agency()
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())

  const page = await browser.newPage({
    baseURL: sandbox,
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce"
  })

  page.setDefaultTimeout(13000)
  const [name, value] = owner.cookie.split("=")
  await page.context().addCookies([{ url: sandbox, name, value }])

  const visit = async (id, post) => {
    await page.goto("/" + catalog[id].path + (post ? "?post=" + post.id : ""))
    await page.locator('[data-page="' + id + '"]').waitFor()
    await page.evaluate(() => document.fonts.ready)
  }

  const { workspaceId, call, root } = owner
  const read = async () => (await call("organization")).data

  const seed = async (posts, preferences) => {
    const { revision } = await read()
    await call(root, "PATCH", { posts: { prepend: posts }, preferences }, { "If-Match": '"' + revision + '"' })
  }

  const path = "connections?workspaceId=" + workspaceId

  async function connect(platform) {
    await call(path, "POST", { action: "connect", platform })

    return (await call(path)).data.accounts.find((a) => a.platform.toLowerCase() === platform)
  }

  return { ...owner, read, seed, connect, visit, page }
}

await test("the immediate publication dialog confirms social and article delivery against real local accounts", async (t) => {
  const { read, call, page, seed, visit, connect, workspaceId } = await session(t)
  const social = createPost("Text", workspaceId, "Open day", "Drop in on Saturday.")
  social.channels = ["Facebook", "LinkedIn"]
  await connect("facebook")
  await connect("linkedin")
  const site = await connect("wordpress")
  const article = createPost("Article", workspaceId, "Saturday guide", "## At the studio\n\nDoors open at ten.")
  const result = await call("connections?workspaceId=" + workspaceId, "POST", { action: "blogs", account: site.id })
  article.variants = { blogId: result.data.blogs[0].id, accountId: site.id, slug: "saturday" }
  await seed([social, article], { [workspaceId + "Approval workflow"]: "Off" })

  for (const post of [social, article]) {
    const blog = post === article
    await visit(blog ? "04.03" : "03.03", post)
    await button(page, blog ? "Publish article" : "Publish now").press("Enter")

    if (blog) {
      await button(page, "Confirm publishing").waitFor()
      await capture(page, "04.05-immediate")
      await button(page, "Confirm publishing").press("Enter")
    }

    const confirm = page.getByRole("dialog", { name: "Publish now?" })
    await confirm.waitFor()
    const deliveries = async () => (await call("local/deliveries?post=" + post.id)).data.deliveries
    assert.equal((await deliveries()).length, 0)
    await capture(page, blog ? "06.02-article" : "06.02-social")
    await button(confirm, "Publish now").click()
    await page.locator('[data-page="06.04"]').waitFor()
    await expect
      .poll(async () => (await read()).document.posts.find((p) => p.id === post.id)?.status, { timeout: 22000 })
      .toBe("Published")
    assert.equal((await deliveries()).length, post.channels.length)
    await capture(page, blog ? "06.04-article" : "06.04-social")
  }
})

await test("ad accounts, approval and paid results persist independently of the organic post", async (t) => {
  const { page, seed, visit, workspaceId, call, read } = await session(t)
  const post = createPost("Text", workspaceId, "Local offer", "Come visit.")
  post.channels = ["LinkedIn"]
  post.status = "Published"
  await seed([post], { [workspaceId + "Require approval for boosts"]: "yes" })
  await visit("06.08", post)
  await button(page, "Add ad account").click()
  await page.getByLabel("Account name", { exact: true }).fill("Studio Ads")
  await page.getByLabel("Spending limit (USD)").fill("200")
  await button(page, "Add account").press("Enter")
  await page.getByText(/left of/).waitFor()
  await capture(page, "06.08-accounts")
  await button(page, "Plan boost").click()
  const budget = page.getByLabel("Total budget (USD)")
  await budget.fill("201")
  await page.getByLabel("Audience", { exact: true }).fill("Local readers")
  const request = button(page, "Request approval")
  await expect(request).toBeDisabled()
  await budget.fill("150")
  await capture(page, "06.08-plan")
  await request.press("Enter")
  await button(page, "Approve boost").waitFor()
  await capture(page, "06.08-pending")
  await button(page, "Approve boost").press("Enter")
  await page.getByText("Running", { exact: true }).waitFor()
  await capture(page, "06.08-paid")
  const ads = (await call("advertising", "POST", { workspaceId })).data
  assert.equal(ads.campaigns.length, 1)
  assert.equal(ads.campaigns[0].budget, 15000)
  assert.ok(ads.campaigns[0].started)
  const edit = { revision: ads.revision - 1, command: { action: "cancel", id: ads.campaigns[0].id } }
  await call("advertising", "POST", { workspaceId, edit }, {}, 409)
  await call("advertising", "POST", { workspaceId: "other" }, {}, 403)
  assert.deepEqual((await read()).document.metrics, [])
})

await test("a saved ordered review routes the second approval to its named editor", async (t) => {
  const { page, read, visit, workspaceId, seed } = await session(t)
  const post = createPost("Text", workspaceId, "Open house", "Doors open at ten.")
  post.channels = ["LinkedIn"]
  await seed([post], { [workspaceId + "Approval workflow"]: "In order" })
  await visit("13.05")
  await button(page, "Add step").press("Enter")
  await page.getByLabel("Step name").last().fill("Final wording")
  await page.getByLabel("Editor email addresses").last().fill("editor@example.test")
  await capture(page, "13.05-steps")
  await button(page, "Save changes").click()
  await page.getByText("Changes saved", { exact: true }).first().waitFor()
  assert.ok((await read()).document.preferences[workspaceId + "approvalSteps"])
  await visit("06.03", post)
  await capture(page, "06.03-steps")
  await button(page, "Start review").click()
  await capture(page, "07.02-first")
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "PATCH" && r.ok()),
    button(page, "Approve step").press("Enter")
  ])
  await page.getByText("Final wording", { exact: true }).first().waitFor()
  await expect(button(page, "Approve step")).toBeDisabled()
  await capture(page, "07.02-steps")
  const saved = (await read()).document.posts[0]
  assert.equal(saved.status, "In review")
  assert.equal(saved.steps[0].votes.length, 1)
  assert.deepEqual(saved.steps[1].votes, [])
})

await test("maintenance queues reminders only for the named editors who still need to vote", async () => {
  const { workspaceId, root, call } = await agency()
  const { document, revision } = (await call("organization")).data

  const steps = [
    { ...newStep(1), editors: "first@example.test" },
    { ...newStep(2), editors: "later@example.test" }
  ]

  const preferences = {
    [workspaceId + "approvalSteps"]: JSON.stringify(steps),
    [workspaceId + "Approval workflow"]: "In order",
    [workspaceId + "approvers"]: "client@example.test"
  }

  const draft = createPost("Text", workspaceId, "Review the menu", "New hours.")
  const review = requestReview({ ...document, preferences }, draft, new Date(Date.now() - 30 * 3600000))
  await call(root, "PATCH", { posts: { prepend: [review] }, preferences }, { "If-Match": '"' + revision + '"' })
  await call("reminder-runs", "POST")
  await call("reminder-runs", "POST")
  await expect
    .poll(
      async () => {
        await call("local/delivery-runs", "POST")
        const inbox = (await call("local/mail")).data.messages

        return inbox.filter((item) => item.topic === "reminder").map((item) => item.recipient)
      },
      { timeout: 20000 }
    )
    .toEqual(["first@example.test"])
})
