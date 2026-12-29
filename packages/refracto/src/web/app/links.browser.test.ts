import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../demo/createDemoSource.ts"
import { clickAt, openInTab } from "../testing/clickAt.ts"
import { pathOf, prepareApp } from "../testing/prepareApp.ts"

const openApp = prepareApp()

const cardOf = (page: Page, text: string) => page.locator(".fui-Card").filter({ hasText: text }).first()
const mainOf = (page: Page) => page.getByRole("navigation", { name: "Main" })
const itemsOf = (page: Page, list: string) => page.getByRole("navigation", { name: list }).getByRole("listitem")

/** Everything that leads to another page as a whole. Only its name or its button is the link. */
const COVERED = [
  {
    name: "a project",
    url: "/projects",
    find: (page: Page) => cardOf(page, "Contoso Air booking"),
    leadsTo: /^\/projects\/\w+\/runs$/
  },
  { name: "a component", url: "/library", find: (page: Page) => cardOf(page, "Button"), leadsTo: /^\/library\/button/ },
  {
    name: "the first problem",
    url: "/accessibility",
    find: (page: Page) => cardOf(page, "See the fix"),
    leadsTo: /^\/accessibility\/\w+\?issue=/
  },
  {
    name: "the stopped issues",
    url: "/accessibility",
    find: (page: Page) => cardOf(page, "stopped in review"),
    leadsTo: /^\/runs\/\d+\/[\w-]+$/
  },
  {
    name: "an issue",
    url: "/accessibility",
    find: (page: Page) => page.locator(".fui-Card").last(),
    leadsTo: /^\/accessibility\/[\w-]+\?issue=/
  },
  {
    name: "a run without a reviewer",
    url: "/team",
    find: (page: Page) =>
      page
        .locator(".fui-Card")
        .filter({ has: page.getByRole("link", { name: "Open", exact: true }) })
        .first(),
    // An opened run goes on to its first screenshot.
    leadsTo: /^\/runs\/\d+(?:\/|$)/
  },
  {
    name: "a team",
    url: "/team?tab=teams",
    find: (page: Page) => cardOf(page, "Booking"),
    leadsTo: /^\/team\/booking$/
  },
  {
    name: "a first picture",
    url: "/runs/900/first-pictures",
    find: (page: Page) => cardOf(page, "Avatar"),
    leadsTo: /^\/runs\/900\/avatar--/
  },
  {
    name: "a change in a list",
    url: "/runs/1042/button--primary",
    find: (page: Page) => itemsOf(page, "Changes").filter({ hasText: "Checkbox" }).first(),
    leadsTo: /^\/runs\/1042\/checkbox--/
  },
  {
    name: "an issue in a list",
    url: "/accessibility/contrast",
    find: (page: Page) => itemsOf(page, "Issues").nth(1),
    leadsTo: /^\/accessibility\/[\w-]+\?issue=/
  },
  {
    name: "a message",
    url: "/inbox/i1",
    find: (page: Page) => page.getByRole("listitem").filter({ hasText: "Lydia Bauer replied to you" }),
    leadsTo: /^\/inbox\/i3$/
  },
  {
    name: "a conversation",
    url: "/runs/1042?comments=open",
    find: (page: Page) =>
      page.getByRole("complementary").getByRole("listitem").filter({ hasText: "Corners match the new spec now." }),
    leadsTo: /^\/runs\/1042.*comment=/
  }
]

describe("everything that leads to another page", () => {
  it.each(COVERED)(
    "opens $name in a new tab with a middle click anywhere on it, and here with the keyboard",
    async ({ url, find, leadsTo }) => {
      const { page } = await openApp(url)
      const place = find(page)
      await place.waitFor()
      await page.waitForLoadState("networkidle")
      const before = page.url()

      for (const height of [0.2, 0.5, 0.9]) {
        expect(await openInTab(place, height)).toMatch(leadsTo)
      }

      expect(page.url()).toBe(before)

      const link = place.getByRole("link").first()
      expect(await link.getAttribute("href")).toMatch(leadsTo)
      await link.press("Enter")
      await expect.poll(() => page.url().slice(new URL(page.url()).origin.length)).toMatch(leadsTo)
    }
  )

  it("opens a page of the menu in a new tab, and here with a click or the keyboard", async () => {
    const { page } = await openApp("/runs")
    const main = mainOf(page)
    expect(await openInTab(main.getByRole("link", { name: "Library" }))).toBe("/library")
    expect(pathOf(page)()).toBe("/runs")

    await main.getByRole("link", { name: "Runs" }).focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Enter")
    await expect.poll(pathOf(page)).not.toBe("/runs")

    await main.getByRole("link", { name: "Team" }).click()
    await expect.poll(pathOf(page)).toBe("/team")
    expect(await main.locator("[aria-current=page]").innerText()).toBe("Team")
  })

  it("opens the page of a button in a new tab, and here with the keyboard", async () => {
    const { page } = await openApp("/nowhere")
    const button = page.getByRole("link", { name: "Go to runs" })

    expect(await openInTab(button)).toBe("/runs")
    expect(pathOf(page)()).toBe("/nowhere")

    await button.press("Enter")
    await expect.poll(pathOf(page)).toBe("/runs")
  })
})

describe("what is in a card or a row", () => {
  it("lets someone choose reviewers without opening the run", async () => {
    const { page } = await openApp("/team")
    const card = page.locator(".fui-Card").filter({ has: page.getByRole("link", { name: "Open", exact: true }) })

    await card.first().getByRole("button").first().click()

    await page.getByRole("dialog", { name: "Reviewers" }).waitFor()
    expect(pathOf(page)()).toBe("/team")
  })

  it("moves through a list with the arrow keys, from link to link", async () => {
    const { page } = await openApp("/runs/1042/button--primary")
    const items = itemsOf(page, "Changes")
    await items.nth(0).getByRole("link").focus()

    await page.keyboard.press("ArrowDown")

    const isFocused = () =>
      items
        .nth(1)
        .getByRole("link")
        .evaluate((link) => link === document.activeElement)

    await expect.poll(isFocused).toBe(true)
  })

  it("brings the open item of a long list into sight", async () => {
    const { page } = await openApp("/runs/1042/tabs--vertical")
    const current = page.getByRole("navigation", { name: "Changes" }).locator("[aria-current=page]")

    await expect.poll(() => current.innerText()).toContain("Tabs")
    const { y, height } = (await current.boundingBox())!

    expect(y + height).toBeLessThanOrEqual(900)
  })

  it("opens a project in this tab with one plain click", async () => {
    const { page } = await openApp("/projects", { source: createDemoSource({ isCrowded: true }) })

    await clickAt(cardOf(page, "Contoso design system"))

    await expect.poll(pathOf(page)).toBe("/runs")
    expect(page.context().pages()).toHaveLength(1)
  })
})
