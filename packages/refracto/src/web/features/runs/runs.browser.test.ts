import type { Locator } from "playwright"
import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { pathOf, prepareApp } from "../../testing/prepareApp.ts"
import { CLOSED_RUN, withClosedPullRequest, withManyWaiting } from "../../testing/sources.ts"

const openApp = prepareApp()

/** Clicks where someone sees it. A link lies above it, so Playwright's own click would wait for the link to go away. */
async function clickAt(place: Locator, button?: "middle") {
  await place.scrollIntoViewIfNeeded()
  const { x, y, width, height } = (await place.boundingBox())!
  await place.page().mouse.click(x + width / 2, y + height / 2, { button })
}

/** In the order in which they need someone. */
const STATUSES = [
  "Needs review",
  "Changes requested",
  "Couldn’t finish",
  "Capturing",
  "Approved",
  "No changes",
  "Closed"
]

it("shows three reviews first, and every other one after a click", async () => {
  const { page } = await openApp("/runs", { source: withManyWaiting(createDemoSource()) })
  const waiting = page.getByRole("region", { name: "Waiting for you" })
  const countReviews = () => waiting.getByRole("heading", { level: 3 }).count()

  await waiting.getByRole("button", { name: "See all 18" }).click()
  await expect.poll(countReviews).toBe(18)

  await page.reload()
  await expect.poll(countReviews).toBe(18)

  await waiting.getByRole("button", { name: "Show fewer" }).click()
  await expect.poll(countReviews).toBe(3)
})

it("puts the oldest of all reviews first when someone asks for that", async () => {
  const { page } = await openApp("/runs?waiting=all", { source: createDemoSource({ isCrowded: true }) })
  const waiting = page.getByRole("region", { name: "Waiting for you" })
  const firstTitle = () => waiting.getByRole("heading", { level: 3 }).first().textContent()
  await expect.poll(firstTitle).toBe("Smaller tooltips")

  await waiting.getByRole("combobox", { name: "Order" }).click()
  await page.getByRole("option", { name: "Oldest first" }).click()

  await expect.poll(firstTitle).toBe("Larger control text")
})

it("doesn’t offer to show more when three reviews are all there are", async () => {
  const { page } = await openApp("/runs")
  const waiting = page.getByRole("region", { name: "Waiting for you" })

  await expect.poll(() => waiting.getByRole("heading", { level: 3 }).count()).toBe(3)
  expect(await waiting.getByRole("button", { name: /See all/ }).count()).toBe(0)
})

it("says in one column how each run went", async () => {
  const { page } = await openApp("/runs")

  const describeStatus = async (title: string) =>
    page.getByRole("row").filter({ hasText: title }).getByRole("gridcell").nth(1).innerText()

  await expect.poll(async () => describeStatus("Darker body text")).toBe("Needs review")
  expect(await describeStatus("Refresh dialog and buttons")).toMatch(/^Needs review\s+19 of 46 reviewed$/)
  expect(await describeStatus("Rounder menus and pickers")).toMatch(/^Changes requested\s+5 of 12 rejected$/)
  expect(await describeStatus("Split theme file")).toMatch(/^Couldn’t finish\s+Storybook didn’t build$/)
  expect(await describeStatus("Bigger toast text")).toBe("Approved")
  expect(await describeStatus("Bump Storybook")).toBe("No changes")
  expect(await describeStatus("Update icon package")).toBe("Capturing")
})

it("opens a run in a new tab with a middle click anywhere on its row or its card", async () => {
  const { page } = await openApp("/runs")
  const row = page.getByRole("row").filter({ hasText: "Bigger toast text" })
  const card = page.getByRole("region", { name: "Waiting for you" }).locator(".fui-Card").last()

  for (const place of [row.getByRole("gridcell").nth(1), row.getByRole("gridcell").last(), card]) {
    const [tab] = await Promise.all([page.context().waitForEvent("page"), clickAt(place, "middle")])
    // On a busy computer, Playwright can keep saying "about:blank" for a tab that has loaded. The tab itself knows better.
    await expect.poll(() => tab.evaluate(() => location.pathname)).toMatch(/^\/runs\/\d+/)
    await tab.close()
  }

  expect(pathOf(page)()).toBe("/runs")

  // They stay a button of their own.
  await row.getByRole("button", { name: /approved/i }).click()
  await page.getByRole("dialog", { name: "Reviewers" }).waitFor()
  expect(pathOf(page)()).toBe("/runs")
})

it("opens a run with a click on its row, and with the keyboard", async () => {
  const { page } = await openApp("/runs")
  const row = page.getByRole("row").filter({ hasText: "Bigger toast text" })
  await clickAt(row.getByRole("gridcell").last())
  await expect.poll(pathOf(page)).toMatch(/^\/runs\/\d+/)

  await page.goBack()
  await page.getByRole("columnheader", { name: "Run", exact: true }).getByRole("button").focus()
  await page.keyboard.press("ArrowDown")
  const first = page.getByRole("row").nth(1).getByRole("link").first()
  await expect.poll(() => first.evaluate((link) => link === document.activeElement)).toBe(true)
  await page.keyboard.press("Enter")
  await expect.poll(pathOf(page)).toMatch(/^\/runs\/\d+/)
})

it("leaves out the runs that a newer one replaced", async () => {
  const { page } = await openApp("/runs")
  await page.getByRole("row").filter({ hasText: "Bigger toast text" }).waitFor()

  expect(await page.getByRole("main").innerText()).not.toMatch(/Try rounder dialog corners|Replaced/)
  await page.getByRole("tab", { name: "Finished" }).click()
  await page.getByRole("row").filter({ hasText: "Bump Storybook" }).waitFor()
  expect(await page.getByRole("main").innerText()).not.toMatch(/Try rounder dialog corners|Replaced/)
})

it("doesn’t ask anyone to review a run whose pull request is closed", async () => {
  const demo = createDemoSource()
  const closed = await demo.loadRun(CLOSED_RUN)
  const { page } = await openApp("/runs", { source: { ...demo, ...withClosedPullRequest(demo) } })
  const row = page.getByRole("row").filter({ hasText: closed!.title })

  await expect.poll(() => row.getByRole("gridcell").nth(1).innerText()).toBe("Closed")
  expect(await row.getByRole("gridcell").nth(3).innerText()).toBe("")
  expect(await page.getByRole("region", { name: "Waiting for you" }).innerText()).not.toContain(closed!.title)

  await page.getByRole("tab", { name: "Needs review" }).click()
  await expect.poll(() => row.count()).toBe(0)
  await page.getByRole("tab", { name: "Finished" }).click()
  await expect.poll(() => row.count()).toBe(1)
})

it("puts the runs that need someone first when it’s sorted by status", async () => {
  const demo = createDemoSource()
  const { page } = await openApp("/runs", { source: { ...demo, ...withClosedPullRequest(demo) } })

  const listStatuses = async () => {
    const rows = await page
      .getByRole("row")
      .filter({ has: page.getByRole("gridcell") })
      .allInnerTexts()

    return rows.map((row) => STATUSES.find((result) => row.includes(result)))
  }

  await page.getByRole("columnheader", { name: "Status" }).getByRole("button").click()
  await expect.poll(async () => [...new Set(await listStatuses())]).toEqual(STATUSES)
})

it("starts a run for a branch that someone looks for, and shows it on top of the list", async () => {
  const { page } = await openApp("/runs")
  await page.getByRole("button", { name: "Start a run" }).click()
  const dialog = page.getByRole("dialog", { name: "Start a run" })
  const branch = dialog.getByRole("combobox", { name: "Branch" })
  await expect.poll(() => branch.inputValue()).toBe("main")

  // The second click closes the list again.
  await branch.click()
  await branch.click()
  await page.keyboard.press("End")
  await page.keyboard.type("toolbar")
  await expect.poll(() => page.getByRole("option").count()).toBe(1)
  await page.getByRole("option", { name: "user/kat/toolbar-icons" }).click()
  await expect.poll(() => branch.inputValue()).toBe("user/kat/toolbar-icons")
  await dialog.getByRole("button", { name: "Start run" }).click()

  await expect.poll(() => dialog.count()).toBe(0)
  await expect.poll(() => page.getByRole("row").nth(1).textContent()).toContain("Swap the icons in the toolbar")
  expect(await page.getByRole("row").nth(1).textContent()).toContain("Capturing")
  expect(pathOf(page)()).toBe("/runs")
})

it("opens the run that a branch has going already", async () => {
  const { page } = await openApp("/runs")
  await page.getByRole("button", { name: "Start a run" }).click()
  await page.getByRole("link", { name: "Open run" }).click()

  await expect.poll(pathOf(page)).toBe("/runs/1044")
})

it("opens a pull request when nobody can start the workflow yet, and forgets that for another branch", async () => {
  const source = { startRun: async () => ({ kind: "needsTrigger" as const, pullRequest: null }) }
  const { page } = await openApp("/runs", { source })
  await page.getByRole("button", { name: "Start a run" }).click()
  const dialog = page.getByRole("dialog", { name: "Start a run" })
  const branch = dialog.getByRole("combobox", { name: "Branch" })
  await branch.click()
  await page.getByRole("option", { name: "user/kat/toolbar-icons" }).click()
  await dialog.getByRole("button", { name: "Start run" }).click()
  await dialog.getByRole("button", { name: "Open pull request" }).click()

  const link = dialog.getByRole("link", { name: "View pull request" })
  await expect.poll(() => link.getAttribute("href")).toContain("/pull/")

  await branch.click()
  await page.getByRole("option", { name: "user/kat/toast-text" }).click()
  await expect.poll(() => dialog.getByRole("button", { name: "Start run" }).count()).toBe(1)
})
