import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()

describe("the inbox", () => {
  it("marks a message as read once someone opens it", async () => {
    const { page, source } = await openApp("/runs")
    const isUnread = async (id: string) => (await source.listNotices()).find((notice) => notice.id === id)?.isUnread
    await page.getByRole("link", { name: "Inbox 4 unread" }).click()
    await page.getByText("Lydia Bauer replied to you").click()

    await expect.poll(pathOf(page)).toBe("/inbox/i3")
    await expect.poll(() => isUnread("i3")).toBe(false)

    await page.getByRole("button", { name: "Mark as unread" }).click()
    await expect.poll(() => isUnread("i3")).toBe(true)
  })

  it("answers a mention without leaving", async () => {
    const { page, source } = await openApp("/inbox/i1")
    await page.getByRole("textbox", { name: "Reply" }).fill("Yes, blue is right")
    await page.keyboard.press("Enter")

    await expect.poll(isShown(page.getByText("Yes, blue is right"))).toBe(true)
    const conversations = await source.listConversations("1042")
    expect(conversations.find(({ id }) => id === "t1")?.messages.at(-1)).toMatchObject({ text: "Yes, blue is right" })
  })

  it("marks everything as read at once", async () => {
    const { page, source } = await openApp("/inbox")
    await page.getByRole("button", { name: "Mark all as read" }).click()

    await expect.poll(async () => (await source.listNotices()).filter(({ isUnread }) => isUnread).length).toBe(0)
    await expect.poll(() => page.getByRole("button", { name: "Mark all as read" }).count()).toBe(0)
  })

  it("shows many messages by run, and the rest of a busy run after a click", async () => {
    const { page } = await openApp("/inbox", { source: createDemoSource({ isCrowded: true }) })
    const busy = page.getByRole("list", { name: "Calmer neutral colors" })
    await expect.poll(() => busy.getByRole("listitem").count()).toBe(4)

    await page.getByRole("button", { name: "Show 8 more" }).click()
    await expect.poll(() => busy.getByRole("listitem").count()).toBe(12)
  })

  it("shows one message at a time in a small window", async () => {
    const { page } = await openApp("/inbox", { width: 390 })
    await page.getByText("Kat Larsson mentioned you").click()
    await expect.poll(isShown(page.getByRole("heading", { level: 1, name: /Dialog/ }))).toBe(true)

    await page.getByRole("link", { name: /Inbox/ }).first().click()
    await expect.poll(isShown(page.getByRole("heading", { level: 1, name: "Inbox" }))).toBe(true)
  })
})
