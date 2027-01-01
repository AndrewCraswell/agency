import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { chromium } from "@playwright/test"
import views from "../src/catalog.json" with { type: "json" }
import { capture, requireSandbox, sandbox as baseURL } from "./view.mjs"

await requireSandbox()

async function desktop(t, { expectConflict = false, expectExpired = false, expectUnavailable = false } = {}) {
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 960 } })
  page.setDefaultTimeout(20000)
  page.setDefaultNavigationTimeout(30000)
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (msg) => {
    if (
      msg.type() === "error" &&
      !msg.text().includes("401 (Unauthorized)") &&
      !(expectUnavailable && msg.text().includes("503 (Service Unavailable)")) &&
      !(expectExpired && msg.text().includes("410 (Gone)")) &&
      !(expectConflict && msg.text().includes("409 (Conflict)"))
    ) {
      errors.push(msg.text().slice(0, 280))
    }
  })
  t.after(async () => {
    if (errors.length) {
      assert.fail(errors.join("\n"))
    }
  })

  return page
}

async function open(page, path) {
  const ready = page.waitForResponse((r) => r.url().endsWith("/api/organization") && r.request().method() === "GET", {
    timeout: 30000
  })

  await page.goto(path, { waitUntil: "domcontentloaded" })
  await ready
  await page.locator("[data-page],form").first().waitFor()
  await page.evaluate(() => document.fonts.ready)
}

const button = (p, name) => p.getByRole("button", { name, exact: true }).first()

await test("the review queue preserves a discussion through sign-in, resolution and reopening", async (t) => {
  const page = await desktop(t)
  const path = "/" + views["07.02"].path
  await open(page, path)
  const text = "Please confirm the opening time."
  const note = page.getByLabel("Review note", { exact: true })
  await note.fill(text)
  await page.route("**/api/organizations/**", (route) => route.fulfill({ status: 401, json: { error: "Expired" } }), {
    times: 1
  })
  await button(page, "Add comment").press("Enter")
  const dialog = page.getByRole("dialog", { name: "Changes haven’t synced" })
  await dialog.getByRole("link", { name: "Open sign-in in a new tab" }).waitFor()
  await capture(page, "07.02-expired")
  await button(dialog, "Retry save").press("Enter")
  await dialog.waitFor({ state: "hidden" })
  const comment = page.getByText(text, { exact: true }).locator("..")
  const action = (label) => comment.getByRole("button", { name: new RegExp("^" + label + " comment by") })
  await action("Resolve").waitFor()
  assert.equal(await note.inputValue(), "")
  await capture(page, "07.02-feedback")

  const save = () =>
    page.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH" && r.ok())

  await comment.getByText("Reply", { exact: true }).click()
  await comment.getByRole("textbox", { name: /Reply to/ }).fill("Confirmed with the client.")
  await Promise.all([save(), button(comment, "Send reply").press("Enter")])
  await capture(page, "07.02-thread")
  await Promise.all([save(), action("Resolve").press("Enter")])
  assert.ok(await action("Reopen").evaluate((element) => document.activeElement === element))
  await open(page, path)
  await action("Reopen").waitFor()
  await page.getByText("Confirmed with the client.", { exact: true }).waitFor()
  await capture(page, "07.02-resolved")
  await Promise.all([save(), action("Reopen").press("Enter")])
  await open(page, path)
  await action("Resolve").waitFor()
  assert.equal(await comment.count(), 1)
})

await test("client approvals, account filters and setup fit a small laptop and a narrow browser", async (t) => {
  const page = await desktop(t)
  await page.emulateMedia({ reducedMotion: "reduce" })

  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })

    for (const id of ["12.01", "12.02", "07.09", "11.01"]) {
      await open(page, "/" + views[id].path)
      await page.locator('[data-page="' + id + '"]').waitFor()
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        id + " overflows at " + width
      )

      if (id === "07.09") {
        const list = page.getByRole("navigation", { name: "Posts to review" })
        const first = list.getByRole("button").first()
        await first.waitFor()
        assert.ok(
          await list.evaluate(
            (el) => el.clientHeight >= el.querySelector("button").offsetHeight && el.scrollWidth <= el.clientWidth
          )
        )
        await first.press("Enter")
        await page.getByRole("heading", { name: "Cold brew season", exact: true }).waitFor({ timeout: 5000 })
        const platform = page.getByText("Instagram", { exact: true }).and(page.locator("b"))
        await platform.waitFor()
        assert.ok(
          await platform.evaluate((el) => el.clientHeight <= Number.parseFloat(getComputedStyle(el).lineHeight) + 1)
        )

        if (width === 1024) {
          await capture(page, "07.08-compact")
        }

        await open(page, "/" + views[id].path)
        await page.locator('[data-page="' + id + '"]').waitFor()
      }

      if (width === 1024) {
        await capture(page, id + "-compact")
      }
    }
  }

  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, "/" + views["09.01"].path)
  await button(page, "Choose a workspace").press("Enter")
  await page.getByRole("option", { name: "Northwind Coffee", exact: true }).click()
  await button(page, "Boosts").press("Enter")
  await page.getByText("Paid performance", { exact: true }).waitFor()
  await capture(page, "09.01-boosts")
})

await test("conflicts keep edits available for export until the user explicitly discards them", async (t) => {
  const page = await desktop(t, { expectConflict: true })
  await open(page, "/" + views["07.02"].path)
  const note = "Local copy of feedback"
  await page.getByLabel("Review note").fill(note)
  await page.route("**/api/organizations/**", (route) => route.fulfill({ status: 409, json: { error: "Conflict" } }), {
    times: 1
  })
  await button(page, "Add comment").click()
  const dialog = page.getByRole("dialog", { name: "Changes haven’t synced" })
  const discard = button(dialog, "Discard edits and reload")
  await discard.waitFor()
  assert.equal(await button(dialog, "Retry save").count(), 0)
  await capture(page, "07.02-conflict")

  const [copy] = await Promise.all([
    page.waitForEvent("download"),
    button(dialog, "Download organization data").click()
  ])

  const stream = await copy.createReadStream()
  const chunks = []

  for await (const chunk of stream) {
    chunks.push(chunk)
  }

  const data = JSON.parse(Buffer.concat(chunks).toString())
  assert.ok(data.posts.some((post) => post.comments?.some((item) => item.text === note)))
  await discard.press("Enter")
  await dialog.waitFor({ state: "hidden" })
  assert.equal(await page.getByText(note, { exact: true }).count(), 0)
})

await test("a failed first load stays out of setup and retries in place without losing the route", async (t) => {
  const page = await desktop(t, { expectUnavailable: true })
  const suspended = Promise.withResolvers()
  let offline = true
  await page.route("**/api/organization", async (route) => {
    if (!offline) {
      await route.continue()

      return
    }

    await suspended.promise
    await route.fulfill({ status: 503, json: { error: "Unavailable" } })
  })
  await Promise.all([
    page.waitForRequest("**/api/organization", { timeout: 60000 }),
    page.goto("/planner", { waitUntil: "commit" })
  ])
  await page.getByRole("main", { name: "Loading workspace" }).waitFor()
  await capture(page, "02.01-loading")
  suspended.resolve()
  const failure = page.getByRole("alert").filter({ hasText: "Couldn’t load your workspace" })
  await failure.waitFor()
  assert.equal(await button(page, "Create workspace").count(), 0)
  await capture(page, "02.01-unavailable")
  offline = false
  await button(failure, "Try again").press("Enter")
  await button(page, "Filters").waitFor()
  assert.equal(new URL(page.url()).pathname, "/planner")
  assert.equal(await failure.count(), 0)
})

await test("empty searches recover in the planner and media library without a workspace change", async (t) => {
  const page = await desktop(t)
  await open(page, "/" + views["02.07"].path)
  const query = page.getByLabel("Search posts")
  await query.fill("missing/" + randomUUID())
  await page.getByText("No matching posts", { exact: true }).waitFor()
  await capture(page, "02.07-empty")
  await button(page, "Clear filters").press("Enter")
  assert.equal(await query.inputValue(), "")
  await button(page, "Media").click()
  const media = page.getByLabel("Search media", { exact: true })
  await media.fill("missing/" + randomUUID())
  await page.getByText("No matching files", { exact: true }).waitFor()
  await capture(page, "10.04-filtered")
  await button(page, "Show all media").press("Enter")
  assert.equal(await media.inputValue(), "")
  await page.getByText("No matching files", { exact: true }).waitFor({ state: "hidden" })
})

await test("planner keyboard and drag moves both require confirmation and respect cancellation", async (t) => {
  const page = await desktop(t)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "/planner")
  await button(page, "Skip to content").press("Enter")
  assert.equal(await page.locator("#workspace-content:focus").count(), 1)
  const cards = page.locator("[data-slot-card]")
  const first = cards.first()
  await first.press("ArrowRight")
  assert.equal(await first.evaluate((el) => el.closest("[data-planner-day]").contains(document.activeElement)), false)
  await page.keyboard.press("ArrowLeft")
  assert.equal(await first.evaluate((el) => el === document.activeElement), true)
  await capture(page, "02.01-keyboard")
  const card = page.locator('[data-planner-day] button[aria-keyshortcuts="M"]').first()
  const original = await card.getAttribute("aria-label")
  const dialog = page.getByRole("dialog", { name: "Reschedule post" })
  await card.press("m")
  await button(dialog, "Cancel").press("Enter")
  await dialog.waitFor({ state: "hidden" })
  const target = page.locator("[data-planner-day]").last()
  await card.dragTo(target, { targetPosition: { x: 12, y: 12 } })
  await dialog.waitFor()
  await capture(page, "02.01-reschedule")
  await page.keyboard.press("Escape")
  await dialog.waitFor({ state: "hidden" })
  assert.equal(await card.getAttribute("aria-label"), original)
  assert.equal(await page.locator("[data-dragging]").count(), 0)
  assert.equal(await card.evaluate((node) => getComputedStyle(node).transitionDuration), "0s")
})

await test("the contact profile sits beside the thread until the inbox switches to two columns", async (t) => {
  const page = await desktop(t)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "/inbox")
  const list = page.getByRole("region", { name: "Conversations", exact: true })
  const thread = page.getByRole("region", { name: "Conversation", exact: true })
  const profile = page.getByRole("complementary", { name: "Contact profile", includeHidden: true })

  for (const width of [1440, 1280, 1152, 1024]) {
    await page.setViewportSize({ width, height: 900 })
    const [left, middle] = await Promise.all([list.boundingBox(), thread.boundingBox()])
    assert.ok(left && middle)
    assert.ok(left.x + left.width <= middle.x + 1)
    assert.ok(middle.height >= 800)
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), 900, "Inbox overflow at " + width)

    if (width >= 1152) {
      const right = await profile.boundingBox()

      assert.ok(right && right.y === middle.y && right.x >= middle.x + middle.width - 1)
    } else {
      assert.equal(await profile.isVisible(), false)
      await button(page, "Profile").press("Enter")
      await page.getByRole("dialog", { name: "Profile" }).waitFor()
    }
  }
})

await test("format shortcuts ignore typing and open dialogs, and Escape returns to the same editor", async (t) => {
  const page = await desktop(t)
  await open(page, "/" + views["04.03"].path)
  await page.getByRole("button", { name: /^Edit paragraph 1/ }).click()
  const body = page.getByRole("textbox", { name: "Article body" })
  await body.fill("")
  await body.pressSequentially("coffee/cake")
  assert.equal(await body.inputValue(), "coffee/cake")
  assert.equal(await page.getByRole("dialog").count(), 0)
  await body.press("Control+k")
  const search = page.getByLabel("Search pages and work")
  await search.fill("c/")
  await search.press("Control+k")
  assert.equal(await page.getByRole("dialog").count(), 1)
  await page.keyboard.press("Escape")
  await search.waitFor({ state: "hidden" })
  assert.equal(await body.inputValue(), "coffee/cake")
})

await test("review setup enforces a deadline and records the admin’s exception before sharing", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["03.12"].path)
  await button(p, "Send for review").press("Enter")
  const dialog = p.getByRole("dialog", { name: "Send for review" })
  const submit = dialog.getByRole("button", { name: /^(Start|Restart) review$/ })
  const deadline = dialog.getByLabel("Review by", { exact: true })
  await deadline.fill("2020-07-19T09:00")
  await dialog.getByRole("alert").filter({ hasText: "future" }).waitFor()
  assert.equal(await submit.isDisabled(), true)
  await deadline.fill("")
  await dialog.getByRole("checkbox", { name: "Facebook", exact: true }).press("Space")
  assert.equal(await submit.isDisabled(), true)
  await dialog.getByLabel("Reason for skipping approval").fill("Client signed off at the meeting")
  await dialog.getByRole("checkbox", { name: "Skip this step" }).press("Space")
  const write = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await submit.click()
  assert.ok((await write).ok())
  const { document } = await (await p.request.get("/api/organization")).json()
  const post = document.posts.find((item) => item.reviewException === "Client signed off at the meeting")
  assert.equal(post.status, "Approved")
  assert.deepEqual(post.clientReview, ["Instagram"])
  assert.ok(
    document.audit.some((item) => item.post === post.id && item.detail.includes("Client signed off at the meeting"))
  )
  await open(p, "/" + views["06.07"].path)
  await button(p, "Share selected posts").click()
  const choice = p.getByRole("checkbox", { name: /Cold brew season/ })

  if (!(await choice.isChecked())) {
    await choice.click()
  }

  await p.getByRole("checkbox", { name: "Simulate a delivery failure" }).click()
  await button(p, "Create review link").click()
  await button(p, "Retry delivery").waitFor()
  await open(p, "/" + views["06.07"].path)
  await button(p, "Retry delivery").press("Enter")
  await p.getByText("Invitation sent to the test inbox").waitFor()
  await button(p, "New code").waitFor()
  assert.equal(await button(p, "Retry delivery").count(), 0)
})

await test("saved account and label choices set the client channels for a new review", async (t) => {
  const p = await desktop(t)
  const workflow = "/" + views["13.05"].path
  const setup = "/" + views["06.03"].path
  const scope = p.getByRole("combobox", { name: "Applies to" })
  const dialog = p.getByRole("dialog", { name: "Send for review" })
  const check = (name) => dialog.getByRole("checkbox", { name, exact: true })

  async function saveWorkflow() {
    const write = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
    await button(p, "Save changes").click()
    assert.ok((await write).ok())
    await open(p, setup)
  }

  await open(p, workflow)
  await scope.selectOption({ label: "Selected accounts" })
  await p.getByRole("switch", { name: /Facebook/ }).press("Space")
  await saveWorkflow()
  assert.equal(await check("Facebook").isChecked(), true)
  assert.equal(await check("Instagram").isChecked(), false)
  await open(p, workflow)
  await scope.selectOption({ label: "Selected labels" })
  assert.equal(await button(p, "Save changes").isDisabled(), true)
  await p.getByLabel("Labels that need client approval").fill("social")
  await saveWorkflow()
  assert.equal(await check("Instagram").isChecked(), true)
  assert.equal(await check("X").isChecked(), true)
})

await test("sample reply round trip stays local, persists both messages and finds the response", async (t) => {
  const p = await desktop(t)
  await open(p, "/inbox")
  await p.getByRole("textbox", { name: "Reply", exact: true }).fill("Local sample reply")
  await button(p, "Review draft").click()
  await button(p, "Simulate reply").click()
  const incoming = p.getByLabel("Sample incoming message")
  await incoming.fill("A local follow-up")
  const write = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await incoming.press("Enter")
  assert.ok((await write).ok())
  await open(p, "/inbox")
  await p.getByText("A local follow-up", { exact: true }).last().waitFor()
  await p.getByText("Local sample reply", { exact: true }).last().waitFor()
  const { document } = await (await p.request.get("/api/organization")).json()
  const chat = document.conversations.find((c) => c.id === document.preferences.selectedConversation)
  assert.equal(chat.reply, "")
  assert.equal(chat.sentiment, "Neutral")
  assert.deepEqual(
    chat.followUps.slice(-2).map((m) => m.direction),
    ["outbound", "inbound"]
  )
})

await test("channel media stay independent of the shared carousel when a draft is saved", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["03.01"].path)
  await p.getByRole("tab", { name: "LinkedIn", exact: true }).click()
  await button(p, "Customize media").click()
  await button(p, "Move photo 2 up").click()
  await p.getByLabel("LinkedIn photo 1 alt text").fill("A channel-specific description")
  await p.getByLabel("First LinkedIn comment").fill("A follow-up")
  await p.getByRole("tab", { name: "Facebook", exact: true }).click()
  await button(p, "Text only").click()
  const write = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Save draft").click()
  assert.ok((await write).ok())
  const { document } = await (await p.request.get("/api/organization")).json()
  const post = document.posts.find((item) => item.variants["firstComment-LinkedIn"] === "A follow-up")
  assert.equal(post.channelMedia.LinkedIn[0].asset, post.gallery[0])
  assert.equal(post.channelMedia.LinkedIn[0].alt, "A channel-specific description")
  assert.deepEqual(post.channelMedia.Facebook, [])
  assert.equal(post.gallery.length, 3)
})

await test("editing a channel follows the preview and preserves custom copy and media search", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["03.01"].path)
  await p.getByRole("tab", { name: "LinkedIn", exact: true }).click()
  await p.getByLabel("LinkedIn caption").fill("A version for LinkedIn")
  await button(p, "Customize media").click()
  await p.getByLabel("Find media").fill("cold brew")
  await capture(p, "03.01-channel")
  await p.getByLabel("Preview channel").selectOption("X")
  await p.getByLabel("X caption").fill("x".repeat(281))
  await p.getByText("Shorten the X version to 280 characters.", { exact: true }).first().waitFor()
  await capture(p, "03.01-validation")
  await p.getByRole("tab", { name: "Shared", exact: true }).click()
  await button(p, "Edit X").click()
  assert.equal(await p.getByLabel("X caption").inputValue(), "x".repeat(281))
  await p.getByLabel("Preview channel").selectOption("LinkedIn")
  assert.equal(await p.getByLabel("LinkedIn caption").inputValue(), "A version for LinkedIn")
})

await test("brand wording persists into a composer and can be previewed and undone", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["10.02"].path)
  await button(p, "Add phrase").click()
  await p.getByLabel("Avoid 1").fill("hurry")
  await p.getByLabel("Prefer 1").fill("stop by")
  const field = p.getByLabel("Practice caption")
  await field.fill("Please hurry")
  await button(p, "Apply wording").click()
  assert.equal(await field.inputValue(), "Please stop by")
  await button(p, "Undo").click()
  assert.equal(await field.inputValue(), "Please hurry")
  await button(p, "Save changes").click()
  await p.getByText("Brand kit saved").first().waitFor()
  await open(p, "/" + views["03.01"].path)
  await p.getByLabel("Shared caption").fill("Please hurry")
  await button(p, "Review brand voice").click()
  await button(p, "Apply wording").click()
  await button(p, "Use caption").click()
  assert.equal(await p.getByLabel("Shared caption").inputValue(), "Please stop by")
})

await test("on-device suggestions require opt-in and only replace the caption after acceptance", async (t) => {
  const p = await desktop(t)
  await p.addInitScript(() => {
    Object.defineProperty(window, "LanguageModel", {
      configurable: true,
      value: {
        availability: async () => "available",
        create: async () => ({ prompt: async () => "A shorter caption", destroy: () => undefined })
      }
    })
  })
  await open(p, "/" + views["10.02"].path)
  const field = p.getByLabel("Practice caption")
  await field.fill("A much longer caption about a new coffee")
  assert.equal(await button(p, "Shorten").count(), 0)
  await open(p, "/" + views["13.06"].path)
  await p.getByRole("switch", { name: "Allow writing suggestions" }).click()
  await button(p, "Save changes").click()
  await p.getByText("Changes saved").first().waitFor()
  await open(p, "/" + views["10.02"].path)
  await field.fill("A much longer caption about a new coffee")
  await button(p, "Shorten").click()
  await button(p, "Use rewrite").waitFor()
  assert.equal(await field.inputValue(), "A much longer caption about a new coffee")
  await button(p, "Use rewrite").click()
  assert.equal(await field.inputValue(), "A shorter caption")
  await button(p, "Undo").click()
  assert.equal(await field.inputValue(), "A much longer caption about a new coffee")
})

await test("the saved May report shows the same counts on its list, cover, delivery detail and printout", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["09.07"].path)
  const row = p.getByRole("row", { name: /The summer hours text post ranked second/ })
  await row.getByText("18 of 18", { exact: true }).waitFor()
  await button(row, "View report").click()
  await p.getByText(/18 of 18 planned posts published/).waitFor()
  await p.emulateMedia({ media: "print" })
  await p
    .getByRole("article", { name: "Printable report" })
    .getByText(/All 18 planned posts went live/)
    .waitFor()
  await p.emulateMedia({ media: "screen" })
  await button(p, "Report actions").click()
  await p.getByRole("menuitem", { name: "Delivery", exact: true }).click()
  await p
    .getByRole("article")
    .getByText(/All 18 planned posts went live/)
    .waitFor()
  await p.getByRole("row", { name: /Blog articles 2 1 1 in review/ }).waitFor()
  await p.reload()
  await p
    .getByRole("article")
    .getByText(/All 18 planned posts went live/)
    .waitFor()
})

await test("stored analytics become a frozen report with printable highlights and next steps", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["09.01"].path)
  await button(p, "Northwind Coffee").click()
  await button(p, "Analytics").click()
  const month = p.getByLabel("Posts published in")
  await month.selectOption({ index: 1 })
  const period = await month.inputValue()
  await p
    .getByText(/measured posts?/)
    .first()
    .waitFor()
  await capture(p, "09.01-period")
  await button(p, "Reports").click()
  await button(p, "New report").click()
  await p.getByLabel("Posts published in").selectOption(period)
  await button(p, "Create draft").click()
  await p.getByLabel("Report title").fill("Local report")
  await button(p, "Refresh results").click()
  await p.getByLabel("Next steps").fill("Review the top post")
  await button(p, "Save report").click()
  await p.getByRole("heading", { name: "Local report" }).waitFor()
  const { document } = await (await p.request.get("/api/organization")).json()
  const report = document.reports.find((r) => r.id === document.preferences.selectedReport)
  assert.ok(report.snapshot?.capturedAt)
  assert.ok(report.snapshot?.topPosts.length)
  assert.equal(report.period, period)
  await p.emulateMedia({ media: "print" })
  const printable = p.getByRole("article", { name: "Printable report" })
  await printable.getByText("Review the top post").waitFor()
  await printable.getByText("Top posts").waitFor()
  assert.ok((await p.pdf()).byteLength > 1000)
  await p.emulateMedia({ media: "screen" })
  await button(p, "All reports").click()
  const { published, planned } = report.snapshot.delivery
  await p
    .getByRole("row", { name: /Local report/ })
    .getByText(published + " of " + planned, { exact: true })
    .waitFor()
})

await test("search opens the selected workspace's media and keeps global search independent", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["01.06"].path)
  const search = p.getByLabel("Search pages and work")
  await search.waitFor()
  assert.equal(await search.inputValue(), "Cold brew")
  await search.fill("Cold brew")
  await p
    .getByRole("option", { name: /Cold brew Summer menu/i })
    .first()
    .click()
  await p.waitForURL("**/" + views["10.04"].path)
  assert.equal(await p.getByLabel("Search media").inputValue(), "Cold brew")
  await p.keyboard.press("Control+k")
  await search.and(p.locator(":focus")).waitFor()
  assert.equal(await search.inputValue(), "")
  await search.press("Escape")
  await p.getByRole("dialog").waitFor({ state: "hidden" })
})

await test("account callbacks discard credentials before rendering and keep the selected workspace", async (t) => {
  const p = await desktop(t)

  const res = await p.request.get("/accounts?workspaceId=first&connected=instagram&connect_token=example", {
    maxRedirects: 0
  })

  assert.equal(res.status(), 303)
  assert.equal(res.headers()["referrer-policy"], "no-referrer")
  assert.equal(res.headers().location, baseURL + "/accounts?workspaceId=first")
})

async function signedInOrganization(t) {
  const p = await desktop(t)
  await p.goto("/register")
  await button(p, "Create account").waitFor()
  await p.getByLabel("Name", { exact: true }).fill("Alex Smith")
  await p.getByLabel("Email").fill(randomUUID() + "@example.test")
  await p.getByLabel("Password").fill(randomUUID())
  await button(p, "Create account").click()
  await p.waitForURL("**/setup")
  await p.getByRole("textbox", { name: "Organization" }).fill("Sports")
  await p.getByRole("textbox", { name: "Workspace" }).fill("Forest Cycling")
  const written = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Continue").click()
  assert.equal((await written).status(), 200)
  await open(p, "/accounts")

  return p
}

await test("the collapsed sidebar centers workspace and user initials, icons and dividers", async (t) => {
  const p = await signedInOrganization(t)
  const rail = p.locator('[data-slot="sidebar-inner"]')
  const workspaceSwitcher = button(p, "Choose a workspace")
  const toggle = button(p, "Toggle Sidebar")
  await toggle.click()

  async function verifyCollapsed() {
    await p.locator('[data-collapsible="icon"]').waitFor({ state: "attached" })
    await rail.evaluate(async (el) =>
      Promise.allSettled(
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.effect?.getTiming().iterations === 1)
          .map((a) => a.finished)
      )
    )

    const layout = await rail.evaluate((el) => {
      const { x, width } = el.getBoundingClientRect()

      return [...el.querySelectorAll('[data-slot="avatar"], [data-sidebar="separator"],button[aria-label]')].map(
        (item) => {
          const rect = item.getBoundingClientRect()

          return {
            name: item.getAttribute("aria-label") || item.dataset.slot,
            center: rect.x + rect.width / 2 - x - width / 2,
            width: rect.width,
            height: rect.height
          }
        }
      )
    })

    assert.equal(layout.filter((i) => i.name === "avatar").length, 2)

    for (const item of layout) {
      assert.ok(Math.abs(item.center) <= 1, JSON.stringify(item))

      if (item.name === "avatar") {
        assert.equal(item.width, 32)
        assert.equal(item.height, 32)
      }
    }

    assert.equal(await workspaceSwitcher.innerText(), "FC")
  }

  await verifyCollapsed()
  await p.setViewportSize({ width: 1380, height: 870 })
  await verifyCollapsed()
  await workspaceSwitcher.press("Enter")
  await p.getByPlaceholder("Find a workspace").waitFor()
  await p.keyboard.press("Escape")
  await toggle.click()
  await workspaceSwitcher.filter({ hasText: "Forest Cycling" }).waitFor()
  await p.setViewportSize({ width: 1024, height: 768 })
  await verifyCollapsed()
  await button(p, "Account").click()
  await p.getByRole("menu", { name: "Account" }).waitFor()
})

await test("sample content persists in D1 and is isolated by cookie", async (t) => {
  const p = await desktop(t)
  await open(p, "/today")
  await button(p, "Planner").click()
  await p.waitForURL("**/planner")
  await p.keyboard.press("Control+k")
  const search = p.getByRole("dialog")
  await search.getByLabel("Search pages and work").fill("LinkedIn and X")
  await search.getByRole("option", { name: /03.03/ }).click()
  await p.waitForURL("**/" + views["03.03"].path)
  await p.getByLabel("Shared caption").fill("This post has no media.")
  const saved = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Save draft").click()
  assert.equal((await saved).status(), 200)
  await open(p, "/planner")
  await button(p, "New summer hours").click()
  await p.getByText("This post has no media.").first().waitFor()
  const other = await p.context().browser().newPage({ baseURL })
  await open(other, "/compose/text-post-for-linkedin-and-x")
  assert.notEqual(await other.getByLabel("Shared caption").inputValue(), "This post has no media.")
})

await test("sign up, onboard, create, review, schedule, change theme and cancel deletion", async (t) => {
  const p = await desktop(t)
  await p.goto("/register")
  await button(p, "Create account").waitFor()
  await p.getByLabel("Name", { exact: true }).fill("Taylor")
  await p.getByLabel("Email").fill(randomUUID() + "@example.test")
  await p.getByLabel("Password").fill(randomUUID())
  await button(p, "Create account").click()
  await p.waitForURL("**/setup")
  await p.getByRole("textbox", { name: "Organization" }).fill("Taylor Organization")
  await p.getByRole("textbox", { name: "Workspace" }).fill("Oak Press")
  await button(p, "Continue").click()
  await button(p, "Save brand kit").click()
  await button(p, "Skip for now").click()
  await button(p, "Text post").click()
  await button(p, "Create draft").click()
  await p.getByLabel("Title", { exact: true }).fill("Fall update")
  await p.getByLabel("Shared caption").fill("We reopen on Monday.")
  await button(p, "Post details").click()
  await p.getByLabel("Publish time in the workspace time zone").fill("2038-09-14T10:00")
  await button(p, "Send for review").click()
  await button(p, "Start review").click()
  await button(p, "Approve 2 versions").click()
  await button(p, "Schedule post").click()
  await p.waitForURL("**/planner")
  await p.getByText("Scheduled", { exact: true }).filter({ visible: true }).first().waitFor()
  await p.locator("output").filter({ hasText: "Saving" }).waitFor({ state: "hidden" })
  await open(p, "/planner")
  await p
    .getByRole("button", { name: /Fall update/ })
    .first()
    .click()
  await button(p, "More options").click()
  await button(p, "Delete post").click()
  await button(p.getByRole("dialog", { name: "Delete this post?" }), "Cancel").click()
  await button(p, "Back").click()
  await button(p, "Account").click()
  const menu = p.getByRole("menu", { name: "Account" })
  await menu.getByRole("menuitemradio", { name: "Dark" }).click()
  await p.locator("html.dark").waitFor({ state: "attached" })
  await menu.getByRole("menuitemradio", { name: "Light" }).click()
  await p.locator("html.dark").waitFor({ state: "detached" })
})

await test("canceling a destination edit preserves the caption, selection and return route", async (t) => {
  const p = await desktop(t)
  const path = "/" + views["03.03"].path
  await open(p, path)
  await p.getByLabel("Shared caption").fill("A post without a photo")
  await p.waitForURL((url) => url.pathname === path && url.searchParams.has("post"))
  const editorUrl = p.url()
  await button(p, "Edit channels").click()
  const dialog = p.getByRole("dialog")
  await dialog.getByRole("checkbox", { name: "LinkedIn" }).click()
  await p.keyboard.press("Escape")
  await p.waitForURL(editorUrl)
  assert.equal(await p.getByLabel("Shared caption").inputValue(), "A post without a photo")
  await p.waitForFunction(() => document.activeElement?.textContent?.trim() === "Edit channels")
  assert.equal(await p.getByRole("tab", { name: "LinkedIn" }).count(), 1)
  await button(p, "Edit channels").click()
  await dialog.getByRole("checkbox", { name: "X", exact: true }).click()
  await button(dialog, "Keep 1 channel").click()
  await p.waitForURL(editorUrl)
  assert.equal(await p.getByRole("tab", { name: "X", exact: true }).count(), 0)
})

await test("a conflicting write keeps the editor open with the unsaved text available", async (t) => {
  const page = await desktop(t, { expectConflict: true })
  const path = "/" + views["03.03"].path
  await open(page, path)
  const caption = page.getByLabel("Shared caption")
  const original = await caption.inputValue()
  await caption.fill("Keep my edits")
  await page.route("**/api/organizations/**", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({ status: 409, json: { error: "Conflict" } })
      : route.continue()
  )
  await button(page, "Save draft").click()
  await button(page, "Save as new draft").waitFor()
  assert.equal(new URL(page.url()).pathname, path)
  assert.equal(await caption.inputValue(), "Keep my edits")
  await button(page, "Use latest version").press("Enter")
  await page.getByText(/The workspace changed/).waitFor({ state: "hidden" })
  assert.equal(await caption.inputValue(), original)
})

await test("switch workspaces, verify compact aligned media, and open a separate persisted sample", async (t) => {
  const page = await desktop(t)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "/today")
  const switcher = button(page, "Choose a workspace")
  await switcher.click()
  const find = page.getByPlaceholder("Find a workspace")
  await find.fill("Harbor")
  await find.press("Enter")
  await switcher.filter({ hasText: "Harbor Books" }).waitFor()
  await button(page, "Northwind Coffee").click()
  const list = page.getByRole("group", { name: "Workspace posts" })
  await list.waitFor()

  const mediaBoxes = () =>
    list.getByRole("button").evaluateAll((rows) =>
      rows.map((r) => {
        const { x, y, width, height } = r.firstElementChild.getBoundingClientRect()

        return { x, y, width, height }
      })
    )

  const preview = await mediaBoxes()
  assert.equal(preview.length, 4)
  assert.ok(preview.every((b) => b.width === 48 && b.height === 48 && b.x === preview[0].x))
  assert.equal(preview[1].y - preview[0].y, 79)
  await button(page, "See all").click()
  const boxes = await mediaBoxes()

  assert.ok(boxes.length >= 8)
  assert.ok(boxes.every((b) => b.width === 40 && b.height === 40 && b.x === boxes[0].x))
  assert.ok(boxes[1].y - boxes[0].y <= 55)
  await button(page, "Show less").click()
  assert.deepEqual(await mediaBoxes(), preview)
  await button(page, "Account").click()
  await Promise.all([
    page.waitForEvent("load"),
    page.getByRole("menuitem", { name: "Explore six months of work" }).click()
  ])
  await page.getByRole("menu").waitFor({ state: "hidden" })
  await page.waitForLoadState("domcontentloaded")
  await button(page, "Account").click()
  await Promise.all([
    page.waitForEvent("load"),
    page.getByRole("menuitem", { name: "Return to original sample" }).click()
  ])
  await page.waitForLoadState("domcontentloaded")
  await list.waitFor()
})

await test("D1 workspace scope drives Inbox, Approvals, Reports and Analytics across reloads", async (t) => {
  const p = await desktop(t)
  await open(p, "/today")
  await button(p, "Harbor Books").click()
  await button(p, "Inbox").click()
  await p.getByRole("tab", { name: "Open 2" }).waitFor()
  await p.getByRole("heading", { name: "Lex Rivera", level: 2 }).waitFor()
  await button(p, "Done").click()
  await p.getByRole("tab", { name: "Open 1" }).waitFor()
  await button(p, "Undo").click()
  await p.getByRole("tab", { name: "Open 2" }).waitFor()
  await p.getByRole("tab", { name: "Team only" }).click()
  const field = p.getByLabel("Private note")
  await field.fill("For our team only")

  const noteSaved = p.waitForResponse(
    (r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH"
  )

  await field.press("Control+Enter")
  assert.ok((await noteSaved).ok())
  await open(p, "/inbox")
  await p.getByText("For our team only").waitFor()
  await button(p, "Approvals").click()
  await button(p, "Review Author Q&A").click()
  await p.getByRole("heading", { name: "Review progress" }).waitFor()
  await button(p, "Reports").click()
  const table = p.getByRole("table")
  await table.waitFor()
  assert.equal(await table.getByRole("row").count(), 3)
  await button(p, "Finish draft").click()
  await p.getByLabel("Report title").fill("Harbor in review")
  await button(p, "Save report").click()
  await p.getByRole("heading", { name: "Harbor in review" }).waitFor()
  await button(p, "All reports").click()
  await button(p, "Analytics").click()
  await p.getByLabel("Results by channel").selectOption("LinkedIn")
  const totals = p.locator('[aria-label="Performance totals"]')
  await totals.waitFor()
  await p.locator("output").filter({ hasText: "Saving" }).waitFor({ state: "hidden" })
  const { document } = await (await p.request.get("/api/organization")).json()
  const results = document.metrics.filter((m) => m.channel === "LinkedIn" && m.workspaceId === document.selected)
  const reach = results.reduce((sum, m) => sum + m.reach, 0)
  assert.ok(results.length > 1)
  await totals.getByTitle(reach.toLocaleString("en-US"), { exact: true }).waitFor()
  await p.getByRole("tab", { name: "Posts", exact: true }).click()
  await p
    .getByRole("button", { name: /Local voices/ })
    .first()
    .click()
  await button(p, "View full post").click()
  await p.getByRole("dialog", { name: /Local voices/ }).waitFor()
  await p.keyboard.press("Escape")
})

await test("carousel preview, non-destructive crop and channel comparison", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["03.01"].path)
  await button(p, "Next photo").click()
  await p.getByText("2 / 4", { exact: true }).waitFor()
  const initial = await (await p.request.get("/api/organization")).json()
  await button(p, "Edit media").click()
  await p.getByRole("heading", { name: "Adjustments" }).waitFor()
  await p.getByLabel("Crop ratio").selectOption("1:1 Square")
  const result = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Apply to this photo").click()
  assert.equal((await result).status(), 200)
  const after = await (await p.request.get("/api/organization")).json()
  assert.equal(after.document.media.length, initial.document.media.length + 1)
  assert.deepEqual(after.document.posts, initial.document.posts)
  await button(p, "Compare").click()
  await p.getByRole("heading", { name: "Check 4 versions" }).waitFor()
  await button(p, "Edit LinkedIn").click()
  await p.getByLabel("LinkedIn caption").waitFor()
})

await test("workspace targets persist and a scheduled day note opens an editable draft", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["01.02"].path)
  const panel = p.getByRole("dialog")
  await panel.getByRole("tab", { name: "Monthly" }).click()
  await button(panel, "Increase goal for Northwind Coffee").click()
  const saved = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(panel, "Save targets").click()
  assert.equal((await saved).status(), 200)
  const { document } = await (await p.request.get("/api/organization")).json()
  assert.equal(document.workspaces[0].monthlyGoal, 1)
  assert.equal(document.workspaces[0].goal, 4)
  await open(p, "/" + views["02.10"].path)
  await panel.getByLabel("Title", { exact: true }).fill("Launch")
  await panel.getByLabel("Day note", { exact: true }).fill("Come see us on Saturday.")
  await button(panel, "Turn into post").click()
  await p.getByLabel("Shared caption").waitFor()
  assert.equal(await p.getByLabel("Shared caption").inputValue(), "Come see us on Saturday.")
})

await test("Instagram framing is saved per slide without replacing the shared media", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["03.02"].path)
  const before = (await (await p.request.get("/api/organization")).json()).document
  const post = before.posts.find((v) => v.title === "Cold brew season" && v.status === "In review")
  const asset = post.gallery.at(-1)
  const zoom = p.getByRole("slider", { name: "Crop zoom" })
  await zoom.press("ArrowRight")
  await button(p, "Reset crop").click()
  assert.equal(await zoom.getAttribute("aria-valuenow"), "100")
  await button(p, "Position photo with arrow keys").press("ArrowRight")
  await zoom.press("ArrowRight")
  await button(p, "Apply crop").click()
  await button(p, "Previous photo").click()
  await button(p, "Next photo").click()
  await p.getByText("Crop applied to Instagram.").waitFor()
  const saved = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Save draft").click()
  assert.equal((await saved).status(), 200)
  const after = (await (await p.request.get("/api/organization")).json()).document
  const updated = after.posts.find((v) => v.id === post.id)
  assert.deepEqual(updated.instagramCrops, { [asset]: { x: 45, y: 50, zoom: 101 } })
  assert.equal(updated.asset, post.asset)
  assert.deepEqual(updated.gallery, post.gallery)
  assert.equal(updated.revision, post.revision + 1)
  assert.deepEqual(after.media, before.media)
})

await test("an article keeps its connected blog, cover, formatting and metadata after saving", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["04.03"].path)
  await button(p, "Choose a blog").press("Enter")
  await button(p, "Local journal").click()
  await p.getByRole("button", { name: /^Edit paragraph 1/ }).click()
  const body = p.getByRole("textbox", { name: "Article body" })
  await body.fill("Mill\nBrew")
  await body.selectText()
  await button(p, "Start list").click()
  await p.getByRole("menuitem", { name: "Bulleted list" }).click()
  assert.equal(await body.inputValue(), "- Mill\n- Brew")
  await capture(p, "04.03-body")
  await body.press("Control+Enter")
  await body.waitFor({ state: "hidden" })
  await button(p, "Post details").click()
  await p.getByLabel("Category", { exact: true }).fill("New coffee")
  await p.getByLabel("Excerpt", { exact: true }).fill("Making coffee at home")
  await p.getByLabel("WordPress author ID", { exact: true }).fill("21")
  await button(p, "Add an optional cover").click()
  await p.getByLabel("Find media").waitFor()
  await capture(p, "04.03-cover")
  await p
    .getByRole("button", { name: /^Use cover / })
    .first()
    .click()
  await button(p, "Remove cover").waitFor()
  const write = p.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/organizations/"))
  await button(p, "Save draft").click()
  assert.ok((await write).ok())
  const { document } = await (await p.request.get("/api/organization")).json()
  const article = document.posts.find((post) => post.variants.category === "New coffee")
  const site = document.accounts.find((a) => a.id === article.variants.accountId)
  assert.equal(site.platform, "WordPress")
  assert.equal(site.workspaceId, article.workspaceId)
  assert.equal(article.variants.blogId, "local-" + site.id)
  assert.equal(article.variants.authorId, "21")
  assert.equal(article.variants.excerpt, "Making coffee at home")
  assert.ok(article.asset)
  await open(p, "/" + views["04.03"].path)
  await button(p, "Preview").click()
  const items = p.getByRole("article").getByRole("listitem")
  await items.first().waitFor()
  assert.deepEqual(await items.allTextContents(), ["Mill", "Brew"])
})

await test("TikTok video search accepts a provider result with the keyboard and clears its ID on edit", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["03.06"].path)
  await button(p, "Back").click()
  await button(p, "Edit channels").click()
  await p.getByRole("checkbox", { name: "TikTok" }).check()
  await p.getByRole("button", { name: /Keep .* channels/ }).click()
  await p.getByRole("tab", { name: "TikTok" }).click()
  await button(p, "Post details").click()
  await button(p, "Search locations").click()
  const search = p.getByRole("combobox", { name: "Search locations" })
  await search.fill("Forest Park")
  await p.getByRole("option", { name: /Forest Park/, selected: true }).waitFor()
  await search.press("Enter")
  const tagged = p.getByText("Tagged on TikTok")
  await tagged.waitFor()
  const field = p.getByRole("textbox", { name: "TikTok location" })
  assert.equal(await field.inputValue(), "Forest Park")
  await field.fill("Road")
  await tagged.waitFor({ state: "hidden" })
})

await test("the Shopify picker saves a blog on the article without changing the WordPress draft", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["05.04"].path)
  await p.getByLabel("Blog name", { exact: true }).fill("Shop news")
  await button(p, "Use blog").click()
  await p.getByText("Shop news", { exact: true }).first().waitFor()
  const saved = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Save draft").click()
  assert.equal((await saved).status(), 200)
  const { document } = await (await p.request.get("/api/organization")).json()
  const shop = document.posts.find((p) => p.channels.includes("Shopify"))
  assert.equal(shop.variants.blog, "Shop news")
  assert.ok(document.posts.some((p) => p.channels.includes("WordPress") && p.variants.blog === "Northwind Journal"))
  await open(p, "/" + views["05.04"].path)
  await button(p, "Shop news").waitFor()
})

await test("the laptop queue filters posts by account and keeps its toolbar on one row", async (t) => {
  const p = await desktop(t)
  await p.setViewportSize({ width: 1024, height: 768 })
  await p.emulateMedia({ reducedMotion: "reduce" })
  await open(p, "/" + views["16.02"].path)
  const picker = p.getByRole("combobox", { name: "Destination account" })
  const textPost = p.getByRole("button", { name: /New summer hours/ })
  await textPost.waitFor()
  await picker.selectOption({ label: "Instagram" })
  await textPost.waitFor({ state: "detached" })

  const bounds = await Promise.all(
    [p.getByRole("tablist", { name: "Approval status" }), picker, button(p, "Workflow")].map((item) =>
      item.boundingBox()
    )
  )

  const centers = bounds.map((b) => b.y + b.height / 2)
  assert.ok(Math.max(...centers) - Math.min(...centers) < 3)
  assert.ok(
    await picker.evaluate((select) => {
      const style = getComputedStyle(select)
      const canvas = document.createElement("canvas")
      const ctx = canvas.getContext("2d")
      ctx.font = style.font

      return (
        ctx.measureText(select.selectedOptions[0].text).width <=
        select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      )
    })
  )
  await picker.selectOption("")
  await textPost.click()
  await p.getByRole("heading", { name: "New summer hours" }).waitFor()
  await button(p, "All approvals").click()
  await p.waitForURL("**/" + views["07.01"].path)
})

await test("global search opens a matched member, remembers the selection and highlights the requested site", async (t) => {
  const p = await desktop(t)
  await open(p, "/today")
  await p.keyboard.press("Control+k")
  const search = p.getByLabel("Search pages and work")
  await search.fill("jordan@northwind.test")
  await search.press("Enter")
  const member = p.getByLabel("Search by name or email")
  await member.waitFor()
  assert.equal(await member.inputValue(), "jordan@northwind.test")
  await p.keyboard.press("Control+k")
  await p.getByRole("option", { name: /Jordan Lee.*jordan@northwind/i }).waitFor()
  await search.fill("WordPress Northwind")
  await p
    .getByRole("option", { name: /WordPress.*Northwind Coffee/ })
    .first()
    .click()
  await p.waitForURL("**/" + views["05.01"].path)
  await p.locator('[data-slot="card"][data-state="selected"]').waitFor()
})

await test("Today paginates active issues and resets the page when filtering accounts", async (t) => {
  const p = await desktop(t)
  await open(p, "/today")
  await p.getByRole("tab", { name: "All 3", exact: true }).waitFor()
  await p.getByRole("tab", { name: "Accounts 1", exact: true }).click()
  await p.getByRole("button", { name: /^Reconnect .*Facebook disconnected/ }).waitFor()
  await button(p, "View all").click()
  const all = p.getByRole("tab", { name: /^All \d+$/ })
  const count = Number((await all.innerText()).split(" ").at(-1))
  assert.ok(count > 9)
  const next = button(p, "Next " + Math.min(9, count - 9) + " items")
  await next.click()
  await button(p, "Previous items").waitFor()
  await p.getByRole("tab", { name: /^Accounts [1-9]\d*$/ }).click()
  await button(p, "Show all " + count).waitFor()
  await p.getByRole("button", { name: /^Reconnect .*Facebook disconnected/ }).waitFor()
  assert.equal(await button(p, "Previous items").count(), 0)
  await button(p, "Show all " + count).click()
  await next.waitFor()
})

await test("compact weeks fit all seven days and expose Feed through the layout menu", async (t) => {
  const p = await desktop(t)
  await p.emulateMedia({ reducedMotion: "reduce" })
  await open(p, "/" + views["02.13"].path)

  for (const width of [1440, 1280, 1024]) {
    await p.setViewportSize({ width, height: width === 1440 ? 960 : 768 })
    // The media query updates React after the viewport has already resized.
    const sidebar = width <= 1280 ? "collapsed" : "expanded"
    await p.locator('[data-slot="sidebar"][data-state="' + sidebar + '"]').waitFor()
    const days = p.locator("[data-planner-day]")
    await days.last().waitFor()
    const boxes = await days.evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().toJSON()))
    assert.equal(boxes.length, 7)
    assert.equal(new Set(boxes.map((r) => r.top)).size, 1)
    assert.ok(boxes[0].left >= 0 && boxes.at(-1).right <= width)
    assert.ok(boxes.every((r) => r.width >= 125))
  }

  await button(p, "Week layout").press("Enter")
  await p.getByRole("menuitem", { name: "Feed" }).press("Enter")
  await p.getByRole("tab", { name: "Feed", selected: true }).waitFor()
  await open(p, "/" + views["16.12"].path)
  await button(p, "Open post").waitFor()
  const preview = p.getByRole("dialog")
  await preview.getByText("New hours", { exact: true }).waitFor()
  await p.keyboard.press("ArrowRight")
  await preview.getByText("Our house roast", { exact: true }).waitFor()
  await p.keyboard.press("ArrowLeft")
  await preview.getByText("New hours", { exact: true }).waitFor()
  await button(p, "Next post").click()
  await preview.getByText("Our house roast", { exact: true }).waitFor()
  await p.keyboard.press("Escape")
  await preview.waitFor({ state: "hidden" })
  await button(p, "9 AM / 6 posts").click()
  await button(p, "Review 2").waitFor()
})

await test("draft ideas use the client with a shortfall and keep the saved drafts with that client", async (t) => {
  const p = await desktop(t)
  await open(p, "/today")
  await button(p, "Suggest drafts").click()
  const panel = p.getByRole("dialog")
  await panel.getByRole("heading", { name: "Mori Matcha" }).waitFor()
  await panel.getByText("Text post", { exact: true }).waitFor()
  const saved = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(panel, "Save 2 drafts").click()
  assert.ok((await saved).ok())
  const { document } = await (await p.request.get("/api/organization")).json()
  const workspace = document.workspaces.find((item) => item.name === "Mori Matcha")
  assert.equal(document.selected, workspace.id)
  assert.ok(document.posts.slice(0, 2).every((post) => post.workspaceId === workspace.id && post.status === "Draft"))
})

await test("the desktop first-week preview keeps all four draft cards on one row", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["12.07"].path)
  const cards = p.locator('[data-slot="card"]')
  const rows = await cards.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top))
  assert.equal(rows.length, 4)
  assert.equal(new Set(rows).size, 1)
  const save = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Save 4 drafts").click()
  assert.ok((await save).ok())
  await p.getByRole("heading", { name: "4 drafts saved" }).waitFor()
  await open(p, "/" + views["12.09"].path)
  await button(p, "New summer hours").waitFor()
  assert.equal(await p.getByRole("heading", { name: "Other drafts" }).count(), 0)
})

await test("filtering delivery history keeps every destination in the results table", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["06.04"].path)
  const history = p.getByRole("complementary", { name: "Delivery history" })
  const filter = button(history, "Filter delivery history")
  const published = history.getByText("Instagram / Published")
  await published.waitFor()
  await filter.click()
  await p.getByRole("menuitemradio", { name: "Failed" }).click()
  await p.getByRole("menu").waitFor({ state: "hidden" })
  await history.getByText("Facebook / Failed").waitFor()
  assert.equal(await published.count(), 0)
  await p.getByRole("table").getByText("Instagram").waitFor()
  await filter.click()
  await p.getByRole("menuitemradio", { name: "All channels" }).click()
  await published.waitFor()
})

await test("the article tab filters the calendar and bulk review only submits visible drafts", async (t) => {
  const p = await desktop(t)
  await open(p, "/planner")
  const tab = (name) => p.getByRole("tab", { name, exact: true })
  await tab("Articles").click()
  await button(p, "Author Q&A").waitFor()
  assert.equal(await button(p, "New summer hours").count(), 0)
  await tab("List").click()
  const before = (await (await p.request.get("/api/organization")).json()).document
  const select = p.getByRole("checkbox", { name: "Select all eligible drafts" })
  await select.press("Space")
  await button(p, "Clear").waitFor()
  const search = p.getByLabel("Search posts")
  await search.fill("New summer hours")
  assert.equal(await button(p, "Send selected drafts for review").count(), 0)
  await search.fill("A slower way to brew")
  // The dated WordPress copy is also visible when Sunday falls in the month on screen.
  const dated = p.getByRole("checkbox", { name: /^Select A slower way to brew .*WordPress/ })

  if (await dated.count()) {
    await dated.uncheck()
  }

  const target = before.posts.find((post) => post.title === "A slower way to brew" && !post.date)
  assert.equal(target.status, "Draft")
  const save = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Send selected drafts for review").click()
  assert.equal((await save).status(), 200)
  await p
    .getByRole("row")
    .filter({ hasText: "A slower way to brew" })
    .filter({ hasText: "Unscheduled" })
    .filter({ hasText: "In review" })
    .waitFor()
  const after = (await (await p.request.get("/api/organization")).json()).document
  const statuses = new Map(after.posts.map((post) => [post.id, post.status]))

  for (const post of before.posts) {
    assert.equal(statuses.get(post.id), post.id === target.id ? "In review" : post.status)
  }
})

await test("an organization owner can share client review access, switch organizations and revoke the grant", async (t) => {
  const p = await desktop(t)

  const reviewer = await p
    .context()
    .browser()
    .newPage({ baseURL, viewport: { width: 1280, height: 960 } })

  reviewer.setDefaultTimeout(10000)
  const ownerMail = randomUUID() + "@example.test"
  const reviewMail = randomUUID() + "@example.test"

  async function register(page, email, name) {
    await page.getByLabel("Name", { exact: true }).fill(name)
    await page.getByLabel("Email", { exact: true }).fill(email)
    await page.getByLabel("Password", { exact: true }).fill(randomUUID())
    await button(page, "Create account").click()
  }

  await p.goto("/register")
  await register(p, ownerMail, "Tess")
  await p.waitForURL("**/setup")
  await p.getByRole("textbox", { name: "Organization" }).fill("Organization A")
  await p.getByRole("textbox", { name: "Workspace" }).fill("North")
  const written = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Continue").click()
  assert.equal((await written).status(), 200)
  await open(p, "/settings/organization-members")
  await button(p, "Invite people").click()
  const form = p.getByRole("dialog")
  await form.getByLabel("Email address").fill(reviewMail)
  await form.getByRole("combobox", { name: "Access to North" }).selectOption("Reviewer")
  await button(form, "Create invitation link").click()
  const invitation = await form.getByLabel("Invitation link").inputValue()
  await reviewer.goto(invitation)
  await reviewer.getByRole("link", { name: "Create an account" }).click()
  await register(reviewer, reviewMail, "Sam")
  await button(reviewer, "Accept invitation").click()
  await reviewer.getByText(/You’re all caught up/).waitFor()
  await open(reviewer, "/accounts")
  assert.equal(await button(reviewer, "Connect an account").count(), 0)
  await open(p, "/settings/organization-members")
  await button(p, "Edit access").click()
  await p.getByRole("combobox", { name: "Access to North" }).selectOption("Contributor")
  await button(p, "Save access").click()
  await p.getByText("North / Contributor").waitFor()
  await open(reviewer, "/today")
  await button(reviewer, "New post").waitFor()
  assert.equal(await button(reviewer, "Accounts").count(), 0)
  await open(reviewer, "/" + views["03.03"].path)
  assert.equal(await button(reviewer, "Schedule post").count(), 0)
  await open(p, "/accounts")
  await button(p, "Connect an account").click()
  await p.getByRole("radio", { name: /I’ll sign in now/ }).check()
  await p.getByRole("checkbox", { name: "LinkedIn" }).check()
  await button(p, "Connect LinkedIn").waitFor()
  await p.keyboard.press("Escape")
  await button(p, "Account").click()
  await p.getByRole("menuitem", { name: "Organizations and security" }).click()
  await p.getByLabel("New organization name").fill("Organization B")
  await button(p, "Create organization").click()
  await p.waitForURL("**/setup")
  await open(p, "/organizations")
  await p.getByRole("button", { name: /Organization A/ }).click()
  await p.waitForURL("**/today")
  await open(p, "/settings/organization-members")
  await button(p, "Remove").click()
  await p
    .getByRole("dialog", { name: /Remove Sam/ })
    .getByRole("button")
    .last()
    .click()
  await p.getByText(reviewMail).waitFor({ state: "hidden" })
  await open(reviewer, "/today")
  await reviewer.getByRole("textbox", { name: "Organization" }).waitFor()
})

await test("a new text template persists with the brand and creates an independent draft", async (t) => {
  const page = await desktop(t)
  const path = "/" + views["10.06"].path
  await open(page, path)
  await button(page, "Create template").click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Template name").fill("Opening notice")
  await dialog.getByLabel("Post text").fill("We open at {time} on Friday.")
  await capture(page, "10.06-edit")
  await button(dialog, "Add template").click()

  const written = page.waitForResponse(
    (r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH"
  )

  await button(page, "Save changes").click()
  assert.equal((await written).status(), 200)
  await open(page, path)
  await page.getByRole("heading", { name: "Opening notice" }).waitFor()
  await page.getByRole("button", { name: "Use template" }).last().click()
  const personalize = page.getByRole("dialog")
  assert.equal(await button(personalize, "Create draft").isDisabled(), true)
  await personalize.getByLabel("time").fill("9 am")
  await capture(page, "10.06-apply")
  await button(personalize, "Create draft").click()
  assert.equal(await page.getByLabel("Shared caption").inputValue(), "We open at 9 am on Friday.")
})

await test("a locked template creates a reusable image without altering its source", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["10.06"].path)
  const initial = (await (await p.request.get("/api/organization")).json()).document
  const buttonEdit = button(p, "Edit Weekly special")
  await buttonEdit.focus()
  await buttonEdit.press("Enter")
  const dialog = p.getByRole("dialog")
  await dialog.getByRole("checkbox", { name: /Lock the brand/ }).check()
  await capture(p, "10.06-brand")
  await button(dialog, "Update template").click()
  const saved = p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH")
  await button(p, "Save changes").click()
  assert.ok((await saved).ok())
  await open(p, "/" + views["10.06"].path)
  await p.getByRole("button", { name: "Use template" }).nth(1).click()

  for (const [field, value] of [
    ["drink", "Tea"],
    ["price", "$4"],
    ["day", "Friday"]
  ]) {
    await dialog.getByLabel(new RegExp(field, "i")).fill(value)
  }

  await capture(p, "10.06-graphic")
  await button(dialog, "Create draft").click()
  await p.getByLabel("Shared caption").waitFor()
  assert.equal(await p.getByLabel("Shared caption").inputValue(), "Enjoy Tea for $4 this Friday.")
  const after = (await (await p.request.get("/api/organization")).json()).document
  assert.equal(after.media.length, initial.media.length + 1)
  assert.equal(after.media[0].folder, "Brand graphics")
  assert.deepEqual(after.media.slice(1), initial.media)
  await capture(p, "03.01-graphic")
})

await test("organized files remain searchable together after a reload", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["10.04"].path)
  await button(p, "Organize").click()
  const panel = p.getByRole("dialog", { name: "Organize files" })
  const boxes = panel.getByRole("checkbox")
  await boxes.nth(1).check()
  await boxes.nth(2).check()
  await panel.getByLabel("Move to folder").fill("Winter")
  await panel.getByLabel("Add tags").fill("promotion, launch")
  await capture(p, "10.04-organize")
  await button(panel, "Update selected files (2)").click()
  await panel.waitFor({ state: "hidden" })
  await open(p, "/" + views["10.04"].path)
  await p.getByLabel("Search media", { exact: true }).fill("promotion winter")
  await p.getByText("2 files", { exact: true }).waitFor()
  await capture(p, "10.04-search")
})

async function mockAccountRequest(p) {
  const commands = []
  const steps = ["instagram", "googlebusiness"].map((platform) => ({ platform, connected: false }))

  const invite = {
    id: randomUUID(),
    steps,
    status: "pending",
    expiresAt: new Date(Date.now() + 604800000).toISOString(),
    inviteUrl: baseURL + "/connect#test-request"
  }

  await p.route("**/api/connections?*", async (route) => {
    if (route.request().method() === "POST") {
      commands.push(route.request().postDataJSON())
      Object.assign(invite, commands.at(-1).details, { sender: "Alex Smith" })
      await route.fulfill({ json: { ok: true, invite } })
    } else {
      await route.fulfill({
        json: { accounts: [], options: [], pending: [], invites: commands.length ? [invite] : [] }
      })
    }
  })

  return { commands, invite }
}

await test("onboarding creates one portal and stays on the account step", async (t) => {
  const p = await signedInOrganization(t)
  const { commands, invite } = await mockAccountRequest(p)
  await open(p, "/" + views["12.03"].path)
  assert.equal(await button(p, "Create link").isDisabled(), true)
  await p.getByRole("checkbox", { name: "Instagram" }).check()
  await p.getByRole("checkbox", { name: "Google Business" }).check()
  await p.getByLabel("Message").fill("Please connect both profiles.")
  await button(p, "Create link").click()
  await button(p, "Copy link").waitFor()
  assert.equal(await p.getByRole("dialog").count(), 0)
  assert.equal(await p.getByRole("link", { name: "Preview portal" }).getAttribute("href"), invite.inviteUrl)
  assert.deepEqual(commands, [
    {
      action: "invite",
      details: { message: "Please connect both profiles." },
      platforms: ["instagram", "googlebusiness"]
    }
  ])
  await open(p, "/" + views["12.03"].path)
  await button(p, "Copy link").waitFor()
  assert.equal(commands.length, 1)
  await capture(p, "12.03-resumed")
  await p.getByRole("checkbox", { name: "Google Business" }).uncheck()
  assert.equal(await button(p, "Copy link").count(), 0)
  await button(p, "Skip for now").click()
  await button(p, "Text post").waitFor()
})

await test("the signed-in chooser and invitation fit Pencil and create one portal for two platforms", async (t) => {
  const p = await signedInOrganization(t)
  const { commands, invite } = await mockAccountRequest(p)
  await button(p, "Connect an account").click()
  const dialog = p.getByRole("dialog").and(p.locator('[data-slot="dialog-content"]'))
  await dialog.getByRole("radio", { name: /Ask the client/, checked: true }).waitFor()
  const boxes = dialog.getByRole("checkbox")
  assert.equal(await boxes.count(), 12)
  assert.equal(await button(dialog, "Continue").isDisabled(), true)
  await button(dialog, "Show 4 more platforms").click()
  assert.equal(await boxes.count(), 16)
  assert.equal(await dialog.getByRole("checkbox", { name: "Slack" }).isDisabled(), true)
  await button(dialog, "Show fewer platforms").click()
  await dialog.getByRole("searchbox").fill("inst")
  await dialog.getByRole("checkbox", { name: "Instagram" }).press("Space")
  await dialog.getByRole("searchbox").fill("")
  await dialog.getByRole("checkbox", { name: "Google Business" }).press("Space")
  await dialog.getByText("2 selected").waitFor()
  await dialog.evaluate(async (el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)))
  assert.equal((await dialog.boundingBox()).width, 760)

  const tiles = await boxes.evaluateAll((elements) =>
    elements.map((element) => element.closest("label").getBoundingClientRect())
  )

  assert.equal(new Set(tiles.map((tile) => tile.x)).size, 4)
  assert.equal(new Set(tiles.map((tile) => tile.y)).size, 3)
  assert.ok(tiles.every((tile) => tile.height === 52))
  await p.setViewportSize({ width: 1024, height: 610 })
  const bounds = await button(dialog, "Continue").boundingBox()
  assert.ok(bounds.y + bounds.height <= 610)
  await button(dialog, "Continue").click()
  await button(dialog, "Remove Instagram").click()
  await button(dialog, "Add").click()
  await p.getByRole("menuitem", { name: "Instagram" }).click()
  await dialog.getByLabel("Client email").fill("contact@example.test")
  await dialog.getByLabel("Message").fill("Please connect both profiles.")
  await button(dialog, "Back").click()
  await button(dialog, "Continue").click()
  assert.equal(await dialog.getByLabel("Client email").inputValue(), "contact@example.test")
  assert.equal(await dialog.getByLabel("Message").inputValue(), "Please connect both profiles.")
  assert.deepEqual(commands, [])
  await p.setViewportSize({ width: 1920, height: 1040 })
  await button(dialog, "Create link").click()
  await button(dialog, "Copy link").waitFor()
  await dialog.evaluate(async (el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)))
  await p.waitForFunction(() => window.innerWidth === 1920)
  assert.equal((await dialog.boundingBox()).width, 560)
  assert.equal(await dialog.getByRole("link", { name: "Preview portal" }).getAttribute("href"), invite.inviteUrl)
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await button(dialog, "Copy link").click()
  await p.getByText("Link copied", { exact: true }).first().waitFor()
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), invite.inviteUrl)
  assert.equal(await dialog.getByRole("combobox").count(), 0)
  assert.equal(await dialog.getByLabel("Message").inputValue(), "Please connect both profiles.")
  assert.deepEqual(commands, [
    {
      action: "invite",
      details: { recipient: "contact@example.test", message: "Please connect both profiles." },
      platforms: ["googlebusiness", "instagram"]
    }
  ])
  await p.keyboard.press("Escape")
  await dialog.waitFor({ state: "hidden" })
  await p.setViewportSize({ width: 390, height: 844 })
  const waiting = p.getByRole("tab", { name: /Waiting for client 2/ })
  await waiting.waitFor()
  const filterBox = await waiting.boundingBox()
  assert.ok(filterBox.x + filterBox.width <= 390)
  await waiting.click()
  const table = p.getByRole("table")
  await table.getByRole("cell", { name: /Google Business location/ }).waitFor()
  const reminder = table.getByRole("link", { name: "Review invitation" })
  assert.equal(await reminder.count(), 2)
  assert.ok(await table.evaluate((el) => el.scrollWidth <= el.clientWidth))
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await p.setViewportSize({ width: 1440, height: 900 })
  const search = p.getByRole("searchbox", { name: "Search accounts" })
  await search.fill("Google")
  await p.getByText(/^Matching accounts 1/).waitFor()
  assert.equal(await reminder.count(), 1)
  await capture(p, "11.01-search")
  await search.fill("unavailable")
  await p.getByText(/^No matching accounts\./).waitFor()
  await button(p, "Clear search").press("Enter")
  assert.equal(await reminder.count(), 2)
  await p.getByRole("tab", { name: "Access requests" }).click()
  const progress = p.getByRole("dialog", { name: "Connection progress" })
  await progress.getByText("0 of 2 connected").waitFor()
  assert.equal(await progress.getByRole("link", { name: "Preview portal" }).getAttribute("href"), invite.inviteUrl)
})

await test("invitation review submits only the approved recipient and version to Outstand", async (t) => {
  const p = await signedInOrganization(t)
  const invite = randomUUID()
  const version = "a".repeat(64)
  const mail = []
  await p.route("**/api/connection-email", async (route) => {
    const body = route.request().postDataJSON()

    if (body.action === "preview") {
      await route.fulfill({
        json: {
          invite,
          version,
          subject: "Connect your accounts",
          html: "<h1>Connect your accounts</h1>",
          from: "Outstand <sender@example.test>"
        }
      })

      return
    }

    mail.push(body)
    await route.fulfill({ json: { recipient: body.recipient, sentAt: new Date().toISOString() } })
  })
  await open(p, "/accounts/client-connection-email?request=" + invite)
  const send = button(p, "Send invitation")
  await send.waitFor()
  assert.equal(await send.isDisabled(), true)
  await p.getByLabel("To", { exact: true }).fill("person@example.test")
  assert.equal(mail.length, 0)
  await send.press("Enter")
  await p.getByText("Invitation sent to person@example.test").waitFor()
  assert.equal(mail.length, 1)
  assert.ok(mail[0].workspaceId)
  assert.deepEqual(mail[0], {
    action: "send",
    workspaceId: mail[0].workspaceId,
    timeZone: await p.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    invite,
    version,
    recipient: "person@example.test"
  })
  assert.equal(await p.locator("a[href^='mailto:']").count(), 0)
})

await test("guests can reopen their checklist, refresh sign-ins and finish without loading an organization", async (t) => {
  const p = await desktop(t)
  let connected = false
  let organizationReads = 0
  p.on("request", (r) => {
    if (r.url().endsWith("/api/organization")) {
      organizationReads++
    }
  })
  await p.route("**/api/connect", async (route) => {
    assert.equal(route.request().headers().cookie, undefined)
    assert.deepEqual(route.request().postDataJSON(), { token: "test-portal" })
    await route.fulfill({
      json: {
        workspaceName: "Bookshop",
        sender: "Alex Smith",
        message: "Please choose the downtown location.",
        organizationName: "Organization",
        expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
        steps: [
          { platform: "instagram", connected: true },
          { platform: "googlebusiness", connected, url: connected ? undefined : "https://provider.test/connect" }
        ]
      }
    })
  })
  await p.goto("/connect#test-portal")
  await p.getByText("Please choose the downtown location.").waitFor()
  await p.getByText("Alex Smith, Organization").waitFor()
  const google = button(p, "Connect Google Business")
  await google.waitFor()
  await p.getByText(/1 of 2 connected/).waitFor()
  const title = p.getByRole("heading", { level: 1 })
  assert.equal((await title.boundingBox()).width, 600)
  const row = p.getByRole("listitem").filter({ has: google })
  assert.equal((await row.boundingBox()).height, 68)
  await p.setViewportSize({ width: 390, height: 844 })
  assert.equal((await title.boundingBox()).width, 350)
  assert.equal((await row.boundingBox()).height, 60)
  await button(p, "Done for now").press("Enter")
  await button(p, "Resume").click()
  await google.press("Enter")
  const dialog = p.getByRole("dialog", { name: "Sign in with Google" })
  const next = dialog.getByRole("link", { name: "Continue to Google" })
  await next.waitFor()
  assert.equal(await next.getAttribute("rel"), "noopener noreferrer")
  assert.equal(await next.getAttribute("target"), "_blank")
  await p.keyboard.press("Escape")
  await dialog.waitFor({ state: "hidden" })
  await google.click()
  await p.context().route("https://provider.test/**", (route) => route.fulfill({ body: "Test provider" }))
  const tab = p.waitForEvent("popup")
  await next.click()
  await (await tab).close()
  await p.getByText("Waiting for Google Business sign-in").waitFor()
  connected = true
  await button(p, "Refresh connections").click()
  await p.getByRole("heading", { name: "Bookshop’s accounts are connected" }).waitFor()
  assert.equal(await p.getByRole("link").count(), 0)
  await p.getByText(/You can close this page/).waitFor()
  assert.equal(organizationReads, 0)
})

await test("an expired portal can request a new link but a revoked link reveals no request details", async (t) => {
  const p = await desktop(t, { expectExpired: true })
  let requested = false

  await p.route("**/api/connect", (route) => {
    const { token, renew } = route.request().postDataJSON()
    requested ||= !!renew

    return route.fulfill({
      status: 410,
      json: token === "expired" ? { expired: true, requested } : { error: "Unavailable" }
    })
  })
  await p.goto("/connect#expired")
  await p.getByRole("heading", { name: "This link has expired" }).waitFor()
  await button(p, "Request a new link").press("Enter")
  await p.getByRole("heading", { name: "New link requested" }).waitFor()
  assert.equal(requested, true)
  await p.goto("/connect#revoked")
  await p.getByRole("heading", { name: "This link is no longer available" }).waitFor()
  assert.equal(await button(p, "Request a new link").count(), 0)
})

await test("location selection persists in a sample without touching provider accounts", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["11.02"].path)
  const providers = []
  p.on("request", (r) => {
    if (r.url().includes("/api/connections") || !r.url().startsWith(baseURL)) {
      providers.push(r.url())
    }
  })
  await p.getByRole("radio", { name: /I’ll sign in now/ }).click()
  await p.getByRole("searchbox", { name: "Search platforms" }).fill("Google Business")
  await p.getByRole("checkbox", { name: /Google Business/ }).click()
  await button(p, "Preview locations").click()
  assert.equal(await p.getByRole("checkbox", { name: /Division St.*3014 SE Division St, Portland/ }).isChecked(), true)
  const main = p.getByRole("checkbox", { name: /Main Street/ })
  await main.press("Space")
  await Promise.all([
    p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH" && r.ok()),
    button(p, "Save 4 locations").click()
  ])
  await open(p, "/" + views["11.04"].path)
  assert.equal(await main.isChecked(), true)
  assert.deepEqual(providers, [])
})

await test("sample invitation preview uses the latest saved message and cannot send mail", async (t) => {
  const page = await desktop(t)
  await open(page, "/" + views["11.05"].path)
  const message = "Please connect your accounts before Friday."
  await page.getByLabel("Message").fill(message)
  await button(page, "Preview invitation").click()
  const email = page.frameLocator('iframe[title="Invitation email"]')
  await email.getByText(message).waitFor()
  assert.equal(await button(page, "Send invitation").isDisabled(), true)
  await page.reload()
  await email.getByText(message).waitFor()
})

await test("share a frozen May report, download its PDF and revoke access for an independent visitor", async (t) => {
  const p = await desktop(t)
  await p.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => undefined } })
  )
  await open(p, "/" + views["09.07"].path)
  await p
    .getByRole("row", { name: /The summer hours text post ranked second/ })
    .getByRole("button", { name: "View report" })
    .click()
  await button(p, "Report actions").click()
  await p.getByRole("menuitem", { name: "Share report" }).click()
  await button(p, "Copy private link").click()
  const url = await p.getByRole("link", { name: "View copy" }).getAttribute("href")
  assert.ok(url.startsWith(baseURL + "/report#"))
  const other = await p.context().browser().newPage()
  const read = other.waitForResponse((res) => res.url().endsWith("/api/shared-report"))
  await other.goto(url)
  const response = await read
  assert.equal(response.status(), 200)
  assert.match(response.headers()["cache-control"], /no-store/)
  const report = await response.json()
  assert.equal(report.workspaceName, "Northwind Coffee")
  assert.equal(report.period, "May 2026")
  assert.equal("recipient" in report, false)
  assert.equal(JSON.stringify(report).includes("@northwindcoffee"), false)
  await other.getByText("18 of 18", { exact: true }).waitFor()
  await capture(other, "09.12-visitor")
  const download = other.waitForEvent("download")
  await button(other, "Download PDF").click()
  const file = await download
  assert.equal(file.suggestedFilename(), "Northwind Coffee May 2026.pdf")
  assert.equal(await file.failure(), null)
  await p.reload()
  await button(p, "Revoke access").click()
  await p.getByText("Delivery history", { exact: true }).click()
  await p.getByText("Access revoked", { exact: true }).waitFor()
  await p.getByText("First opened", { exact: true }).waitFor()
  const revoked = other.waitForResponse((res) => res.url().endsWith("/api/shared-report"))
  await other.reload()
  assert.equal((await revoked).status(), 404)
  await other.getByText(/This link is unavailable/).waitFor()
})

await test("report actions fit a narrow screen and monthly drafts do not require a recipient", async (t) => {
  const p = await desktop(t)
  await p.setViewportSize({ width: 390, height: 844 })
  await open(p, "/" + views["09.12"].path)
  const panel = p.getByRole("dialog")
  const repeat = p.getByRole("switch", { name: /Repeat monthly/ })
  await repeat.press("Space")
  await p.getByRole("combobox", { name: "Monthly schedule" }).selectOption({ index: 1 })

  for (const name of ["Copy private link", "Revoke access", "Cancel", "Save delivery preferences"]) {
    const action = button(panel, name)
    await action.scrollIntoViewIfNeeded()
    const bounds = await action.boundingBox()
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 390, name)
  }

  await button(panel, "Save delivery preferences").press("Enter")
  await p.getByText("First Monday at 9 AM Pacific", { exact: true }).waitFor()
  await p.reload()
  await p.getByText("First Monday at 9 AM Pacific", { exact: true }).waitFor()
  const { document } = await (await p.request.get("/api/organization")).json()
  const report = document.reports[0]
  assert.equal(document.preferences.selectedReport, report.id)
  assert.equal(document.preferences["repeat-" + report.id], "on")
  assert.equal(report.recipient, "")
  assert.equal(report.sentAt, undefined)
  await p.setViewportSize({ width: 1440, height: 960 })
  await open(p, "/" + views["09.07"].path)
  await button(p, "Delivery schedules").click()
  await button(panel, "Pause").click()
  await button(panel, "Resume").waitFor()
  await capture(p, "09.07-paused")
  await button(panel, "Resume").click()
  await button(panel, "Pause").waitFor()
})

await test("the report options keep hidden sections out of the print view", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["09.13"].path)
  const panel = p.getByRole("dialog")
  await button(panel, "Sections and branding").click()
  await p.getByRole("checkbox", { name: "Results by channel" }).uncheck()
  await p.getByRole("checkbox", { name: "Best posts by reach" }).uncheck()
  await capture(p, "09.13-sections")
  await p.keyboard.press("Escape")
  await button(panel, "Preview report").click()
  await p.emulateMedia({ media: "print" })
  const print = p.getByLabel("Printable report")
  await print.waitFor()
  assert.equal(await print.getByText("Results by channel").count(), 0)
  assert.equal(await print.getByText("Top posts").count(), 0)
  await capture(p, "09.10-print")
})

await test("internal and client reminder preferences stay independent across reloads", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["13.05"].path)
  const toggle = p.getByText(/Internal review/, { exact: false }).first()
  await toggle.click()
  const internal = p.getByRole("combobox", { name: "Internal reminder" })
  const reminder = p.getByRole("combobox", { name: "Remind after", exact: true })
  assert.equal(await internal.inputValue(), "24 hours")
  assert.equal(await reminder.inputValue(), "48 hours")
  await internal.selectOption("Never")
  await Promise.all([
    p.waitForResponse((r) => r.url().includes("/api/organizations/") && r.request().method() === "PATCH" && r.ok()),
    button(p, "Save changes").click()
  ])
  await p.reload()
  await toggle.click()
  assert.equal(await internal.inputValue(), "Never")
  assert.equal(await reminder.inputValue(), "48 hours")
})

await test("the sample portal previews partial progress without requesting account access", async (t) => {
  const p = await desktop(t)
  const unexpected = []

  await p.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname

    if (
      path === "/api/organization" ||
      (path.startsWith("/api/organizations/sample") && route.request().method() === "PATCH")
    ) {
      return route.continue()
    }

    unexpected.push(path)

    return route.abort()
  })
  await open(p, "/" + views["11.05"].path)
  await button(p, "Preview portal").click()
  await p.getByText("0 of 3 connected").waitFor()
  await button(p, "Connect Facebook").click()
  await button(p, "Preview connection").click()
  await p.getByText("1 of 3 connected").waitFor()
  await button(p, "Done for now").click()
  await p.getByRole("heading", { name: "You can finish later" }).waitFor()
  await open(p, "/" + views["11.08"].path)
  await p.getByText("0 of 3 connected").waitFor()
  assert.deepEqual(unexpected, [])
})

await test("the planner scrolls its rows separately from the selection toolbar", async (t) => {
  const p = await desktop(t)
  await open(p, "/" + views["02.07"].path)
  const rows = p.locator('[data-slot="table-container"]')
  await p
    .getByRole("checkbox", { name: /^Select Cold brew season/ })
    .first()
    .click()
  const actions = p.getByRole("region", { name: "Selected posts" })
  await actions.waitFor()
  await rows.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  const bounds = await rows.boundingBox()
  const bar = await actions.boundingBox()
  assert.ok(await rows.evaluate((el) => el.scrollTop > 0))
  assert.ok(bounds.y + bounds.height <= bar.y)
  assert.ok(bar.y + bar.height <= p.viewportSize().height)
  await button(actions, "Clear").click()
  await actions.waitFor({ state: "detached" })
})

await test("reconnection keeps the requested platform when the account loads after the dialog", async (t) => {
  const p = await signedInOrganization(t)
  const id = randomUUID()
  const commands = []

  await p.route("**/api/connections?*", async (route) => {
    const workspaceId = new URL(route.request().url()).searchParams.get("workspaceId")

    if (route.request().method() !== "GET") {
      commands.push(route.request().postDataJSON())

      return route.abort()
    }

    const entry = { id, workspaceId, name: "Forest Cycling", platform: "Facebook", state: "Reconnect" }

    await route.fulfill({ json: { accounts: [entry], pending: [], options: [], invites: [] } })
  })
  await open(p, "/accounts")
  await button(p, "Reconnect Facebook for Forest Cycling").click()
  const dialog = p.getByRole("dialog", { name: "Reconnect account" })
  await dialog.getByRole("heading", { name: "Reconnect Facebook" }).waitFor()
  await button(dialog, "Reconnect").click()
  await p.getByText("Connect Facebook?", { exact: true }).waitFor()
  await p.keyboard.press("Escape")
  assert.deepEqual(commands, [])
})
