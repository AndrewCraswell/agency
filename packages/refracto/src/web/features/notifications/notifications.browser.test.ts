import type { Page } from "playwright"
import { describe, expect, it, vi, type Mock } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { notImplemented } from "../../../review/notImplemented.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()

const bellOf = (page: Page) => page.getByRole("button", { name: /^Notifications/ })
const listOf = (page: Page) => page.getByRole("dialog", { name: "Notifications" })

const MINUTE = 60_000

type CountUnread = () => Promise<number>

/** Loads the page again, with a clock that a test can turn. Only what is asked from then on counts. */
async function startOverWithClock(page: Page, countUnread: Mock<CountUnread>) {
  await expect.poll(() => countUnread.mock.calls.length).toBe(1)
  await page.clock.install()
  countUnread.mockClear()
  await page.reload()
  await expect.poll(() => countUnread.mock.calls.length).toBe(1)
}

describe("the notifications", () => {
  it("lead to what they are about, and count as read then", async () => {
    const { page, source } = await openApp("/runs")
    await page.getByRole("button", { name: "Notifications, 4 unread" }).click()
    await listOf(page).getByText("Lydia Bauer replied to you").click()

    await page.waitForURL(/\/runs\/1042\/button--primary\?.*comment=t2/)
    await expect.poll(() => source.countUnreadNotices()).toBe(3)
    await expect.poll(isShown(page.getByRole("button", { name: "Notifications, 3 unread" }))).toBe(true)
    expect(await listOf(page).count()).toBe(0)
  })

  it("can be marked as read without leaving, one by one or all at once", async () => {
    const { page, source } = await openApp("/library")
    await bellOf(page).click()
    const row = listOf(page).getByRole("listitem").filter({ hasText: "Kat Larsson mentioned you" })
    await expect.poll(isShown(row.getByRole("img", { name: "Unread" }))).toBe(true)
    await row.hover()
    await row.getByRole("button", { name: "Mark as read" }).click()
    await expect.poll(() => source.countUnreadNotices()).toBe(3)

    await listOf(page).getByRole("button", { name: "Mark all as read" }).click()
    await expect.poll(() => source.countUnreadNotices()).toBe(0)
    await expect.poll(() => listOf(page).getByRole("img", { name: "Unread" }).count()).toBe(0)

    // Nobody with a keyboard is lost, although the button is gone.
    await page.keyboard.press("Escape")
    await expect.poll(() => listOf(page).count()).toBe(0)
    expect(pathOf(page)()).toBe("/library")
  })

  it("load the older ones after a click", async () => {
    const { page } = await openApp("/library", { source: createDemoSource({ isCrowded: true }) })
    await bellOf(page).click()
    const rows = listOf(page).getByRole("listitem")
    await expect.poll(() => rows.count()).toBe(10)

    await listOf(page).getByRole("button", { name: "Load more" }).click()
    await expect.poll(() => rows.count()).toBeGreaterThan(10)
  })

  it("lead to other projects, too", async () => {
    const demo = createDemoSource()

    const { page, source } = await openApp("/library", {
      source: {
        ...demo,
        async listNotices(after) {
          const { notices, next } = await demo.listNotices(after)
          const project = { id: "checkout", name: "Checkout", isOpen: false }

          return { notices: notices.map((notice) => ({ ...notice, project })), next }
        }
      }
    })

    await bellOf(page).click()
    await listOf(page).getByText("Mona Kane asked you to review").click()
    await page.waitForURL("**/projects/checkout/runs/1041")
    await expect.poll(() => source.countUnreadNotices()).toBe(3)
  })

  it("cover the page in a small window", async () => {
    const { page } = await openApp("/library", { width: 390 })
    await bellOf(page).click()
    await expect.poll(isShown(listOf(page).getByText("Kat Larsson mentioned you"))).toBe(true)
    const box = await listOf(page).boundingBox()

    expect(box).toMatchObject({ x: 0, y: 56, width: 390 })
  })

  it("come back after the first request has failed", async () => {
    const countUnreadNotices = vi.fn<CountUnread>().mockRejectedValue(new Error("No answer."))
    const { page } = await openApp("/library", { source: { countUnreadNotices } })
    await startOverWithClock(page, countUnreadNotices)
    expect(await bellOf(page).count()).toBe(0)

    countUnreadNotices.mockResolvedValue(2)
    await page.clock.runFor(MINUTE)
    await expect.poll(isShown(page.getByRole("button", { name: "Notifications, 2 unread" }))).toBe(true)
  })

  it("aren’t there on a server without them, which nobody asks again", async () => {
    const countUnreadNotices = vi.fn<CountUnread>(async () => notImplemented("notifications"))
    const { page } = await openApp("/library", { source: { countUnreadNotices } })
    await startOverWithClock(page, countUnreadNotices)

    await page.clock.runFor(3 * MINUTE)
    await page.evaluate(() => window.dispatchEvent(new Event("focus")))
    await page.clock.runFor(1000)
    expect(await bellOf(page).count()).toBe(0)
    expect(countUnreadNotices).toHaveBeenCalledTimes(1)
  })
})
