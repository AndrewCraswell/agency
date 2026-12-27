import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { prepareApp } from "../../testing/prepareApp.ts"
import { withManyWaiting } from "../../testing/sources.ts"

const openApp = prepareApp()

/** In the order in which they need someone. */
const RESULTS = [
  "Needs review",
  "Changes requested",
  "Couldn’t finish",
  "Capturing",
  "Approved",
  "No changes",
  "Replaced"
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

  const describeResult = async (title: string) =>
    page.getByRole("row").filter({ hasText: title }).getByRole("gridcell").nth(1).innerText()

  await expect.poll(async () => describeResult("Darker body text")).toMatch(/^Needs review\s+9 screenshots$/)
  expect(await describeResult("Refresh dialog and buttons")).toMatch(/^Needs review\s+19 of 46 reviewed$/)
  expect(await describeResult("Rounder menus and pickers")).toMatch(/^Changes requested\s+5 of 12 rejected$/)
  expect(await describeResult("Split theme file")).toMatch(/^Couldn’t finish\s+Storybook didn’t build$/)
  expect(await describeResult("Bigger toast text")).toMatch(/^Approved\s+2 screenshots$/)
  expect(await describeResult("Bump Storybook")).toBe("No changes")
  expect(await describeResult("Update icon package")).toBe("Capturing")
  expect(await describeResult("Try rounder dialog corners")).toBe("Replaced")
})

it("doesn’t ask anyone to review a run that a newer one replaced", async () => {
  const { page } = await openApp("/runs")
  const row = page.getByRole("row").filter({ hasText: "Try rounder dialog corners" })
  await row.waitFor()

  expect(await row.getByRole("gridcell").nth(3).innerText()).toBe("")
  expect(await page.getByRole("region", { name: "Waiting for you" }).innerText()).not.toContain("rounder dialog")

  await page.getByRole("tab", { name: "Needs review" }).click()
  await expect.poll(() => row.count()).toBe(0)
  await page.getByRole("tab", { name: "Finished" }).click()
  await expect.poll(() => row.count()).toBe(1)
})

it("puts the runs that need someone first when it’s sorted by result", async () => {
  const { page } = await openApp("/runs")

  const listResults = async () => {
    const rows = await page
      .getByRole("row")
      .filter({ has: page.getByRole("gridcell") })
      .allInnerTexts()

    return rows.map((row) => RESULTS.find((result) => row.includes(result)))
  }

  await page.getByRole("columnheader", { name: "Result" }).getByRole("button").click()
  await expect.poll(async () => [...new Set(await listResults())]).toEqual(RESULTS)
})
