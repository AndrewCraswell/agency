import assert from "node:assert/strict"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { capture, openView, requireSandbox, sandbox } from "./view.mjs"

await requireSandbox()

async function client(t) {
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL: sandbox, reducedMotion: "reduce", timezoneId: "America/Los_Angeles" })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))

  return page
}

async function fits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
}

await test("the client calendar preserves the date and opens a read-only post or its pending channel", async (t) => {
  const page = await client(t)
  await openView(page, "07.07", { width: 1024, height: 768 })
  const title = page.getByRole("heading", { level: 1 })
  const week = await title.innerText()
  await page.getByRole("button", { name: "Next period" }).press("Enter")
  await expect(title).not.toHaveText(week)
  const next = await title.innerText()
  await page.getByRole("tab", { name: "Month", exact: true }).press("Enter")
  await expect(title).not.toHaveText(next)
  await capture(page, "07.07-month")
  await page.getByRole("tab", { name: "Week", exact: true }).press("Enter")
  await expect(title).toHaveText(next)
  await page.getByRole("button", { name: "Today", exact: true }).press("Enter")
  await expect(title).toHaveText(week)
  const post = page.getByRole("button", { name: "View Meet our baristas" })

  if (!(await post.count())) {
    await page.getByRole("button", { name: "Next period" }).press("Enter")
  }

  await expect(post).toBeVisible()
  await fits(page)
  await capture(page, "07.07-compact")
  await post.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Meet our baristas" })
  await expect(dialog).toContainText("Meet Leo")
  await expect(dialog.getByRole("button", { name: /approve/i })).toHaveCount(0)
  await capture(page, "07.07-post")
  await page.keyboard.press("Escape")
  await expect(post).toBeFocused()
  await page.setViewportSize({ width: 390, height: 844 })
  await fits(page)
  await capture(page, "07.07-agenda")
  await page.getByRole("combobox", { name: "Calendar channel" }).selectOption("X")
  await expect(page.getByRole("button", { name: "Review Cold brew season" })).toHaveCount(0)
  await page.getByRole("button", { name: "Review New summer hours" }).press("Enter")
  await expect(page.getByRole("heading", { name: "New summer hours", exact: true })).toBeVisible()
  await expect(page.getByRole("tab", { name: /^X( v\d+)?$/ })).toHaveAttribute("aria-selected", "true")
  await fits(page)
  await capture(page, "07.09-channel")
})

await test("review shortcuts move focus without submitting a decision", async (t) => {
  const page = await client(t)
  await openView(page, "07.08")
  const queue = page.getByRole("navigation", { name: "Posts to review" }).getByRole("button")
  await queue.first().press("j")
  await expect(queue.nth(1)).toBeFocused()
  await expect(queue.nth(1)).toHaveAttribute("aria-current", "true")
  await page.keyboard.press("k")
  await expect(queue.first()).toBeFocused()
  await expect(queue.first()).toHaveAttribute("aria-current", "true")
  await page.keyboard.press("r")
  await expect(page.getByRole("button", { name: "Request changes" })).toBeFocused()
  await page.keyboard.press("a")
  await expect(page.getByRole("button", { name: /^Approve Instagram/ })).toBeFocused()
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

await test("the Results tab opens the complete report and returns focus after Escape", async (t) => {
  const page = await client(t)
  await openView(page, "07.12")
  const read = page.getByRole("button", { name: /Read May.*report/ })
  await read.press("Enter")
  const dialog = page.getByRole("dialog", { name: "May 2026 report" })
  await expect(dialog.getByRole("article")).toContainText("The summer hours text post ranked second by reach.")
  await expect(dialog.getByRole("button", { name: "Download PDF" })).toBeVisible()
  await expect(dialog).not.toContainText("team@northwindcoffee.example")
  await capture(page, "07.12-report")
  await page.keyboard.press("Escape")
  await expect(read).toBeFocused()
  await page.setViewportSize({ width: 390, height: 844 })
  await fits(page)
  await capture(page, "07.12-narrow")
  await read.press("Enter")
  await expect(dialog).toBeVisible()
  assert.ok(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth))
  await capture(page, "07.12-report-narrow")
})
