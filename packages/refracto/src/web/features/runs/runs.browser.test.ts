import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { prepareApp } from "../../testing/prepareApp.ts"
import { withManyWaiting } from "../../testing/sources.ts"

const openApp = prepareApp()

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
