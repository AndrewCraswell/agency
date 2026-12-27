import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()

const boxOf = (page: Page) => page.getByRole("combobox", { name: "Search" })

const optionsOf = (page: Page) => () => page.getByRole("option").count()

/** The one that Enter opens. The caret stays in the box, so only the box says which one it is. */
const activeOf = (page: Page) => () =>
  boxOf(page).evaluate((box) => {
    const id = box.getAttribute("aria-activedescendant")

    return id && document.getElementById(id)?.textContent
  })

describe("searching", () => {
  it("opens what someone picked with the arrow keys, and starts again the next time", async () => {
    const { page } = await openApp("/library")
    await boxOf(page).click()
    await page.keyboard.type("booking")
    await expect.poll(activeOf(page)).toContain("Booking")

    await page.keyboard.press("ArrowDown")
    await expect.poll(activeOf(page)).toContain("Contoso Air booking")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")

    await expect.poll(pathOf(page)).toBe("/projects/teams/booking")
    await expect.poll(isShown(page.getByRole("listbox"))).toBe(false)
    expect(await boxOf(page).inputValue()).toBe("")
  })

  it("opens a team, a component, and the review of a story after a click", async () => {
    const { page } = await openApp("/library")

    for (const { text, name, path } of [
      { text: "payments", name: /^Payments/, path: "/projects/teams/payments" },
      { text: "slider", name: /^Slider Component/, path: "/library/slider-default" },
      { text: "dropdown open", name: /^Dropdown open/, path: "/runs/1042/dropdown--open" }
    ]) {
      await boxOf(page).click()
      await page.keyboard.type(text)
      await page.getByRole("option", { name }).first().click()
      await expect.poll(pathOf(page)).toBe(path)
    }
  })

  it("opens the best match when Enter comes before the results", async () => {
    const { page } = await openApp("/library")
    await page.getByRole("heading", { name: "Library" }).waitFor()

    await page.keyboard.press("Control+k")
    await page.keyboard.type("storefront")
    await page.keyboard.press("Enter")

    await expect.poll(pathOf(page)).toBe("/projects/teams/storefront")
  })

  it.each([
    { what: "closes the search", key: "Escape" },
    { what: "goes on typing", key: "s" }
  ])("opens nothing when someone $what before the results are there", async ({ key }) => {
    const demo = createDemoSource()
    const answer = Promise.withResolvers<void>()

    const { page } = await openApp("/library", {
      source: {
        loadSearchable: async () => {
          await answer.promise

          return demo.loadSearchable()
        }
      }
    })

    await page.getByRole("heading", { name: "Library" }).waitFor()
    await boxOf(page).click()
    await page.keyboard.type("storefront")
    const asked = page.waitForRequest(/\/api\/search/)
    await page.keyboard.press("Enter")
    await asked
    await page.keyboard.press(key)

    const answered = page.waitForResponse(/\/api\/search\?.*storefront(&|$)/)
    answer.resolve()
    await answered
    // Opening the best match would only take a moment from here.
    await page.waitForTimeout(500)

    expect(pathOf(page)()).toBe("/library")
  })

  it("leaves the box after it opened a review, so that the shortcuts work there", async () => {
    const { page } = await openApp("/library")
    await boxOf(page).click()
    await page.keyboard.type("dropdown open")
    await page.getByRole("option", { name: /^Dropdown open/ }).waitFor()
    await page.keyboard.press("Enter")
    await expect.poll(pathOf(page)).toBe("/runs/1042/dropdown--open")
    await page
      .getByRole("button", { name: /^Approve/ })
      .first()
      .waitFor()

    await page.keyboard.press("?")

    await expect.poll(isShown(page.getByRole("dialog", { name: "Keyboard shortcuts" }))).toBe(true)
  })

  it("closes with Escape and keeps the text, and the button clears it before it closes", async () => {
    const { page } = await openApp("/library")
    await boxOf(page).click()
    await page.keyboard.type("but")
    await page.getByRole("option").first().waitFor()

    await page.keyboard.press("Escape")
    await expect.poll(isShown(page.getByRole("listbox"))).toBe(false)
    expect(await boxOf(page).inputValue()).toBe("but")

    await boxOf(page).click()
    await page.getByRole("button", { name: "Clear", exact: true }).click()
    expect(await boxOf(page).inputValue()).toBe("")
    await expect.poll(isShown(page.getByRole("group", { name: "Waiting for you" }))).toBe(true)

    await page.getByRole("button", { name: "Close", exact: true }).click()
    await expect.poll(isShown(page.getByRole("listbox"))).toBe(false)
  })

  it("closes when someone clicks somewhere else, or goes on with Tab", async () => {
    const { page } = await openApp("/library")
    await page.getByRole("heading", { name: "Library" }).waitFor()

    await boxOf(page).click()
    await page.getByRole("listbox").waitFor()
    await page.mouse.click(1300, 600)
    await expect.poll(isShown(page.getByRole("listbox"))).toBe(false)

    await boxOf(page).click()
    await page.getByRole("listbox").waitFor()
    await page.getByRole("button", { name: "Keyboard shortcuts" }).focus()
    await expect.poll(isShown(page.getByRole("listbox"))).toBe(false)
  })
})

it("covers everything on the page below it", async () => {
  const { page } = await openApp("/projects")
  await page.getByRole("heading", { name: "Projects" }).waitFor()
  await boxOf(page).click()
  await page.keyboard.type("contoso")
  await expect.poll(optionsOf(page)).toBe(6)

  const isCovered = () =>
    page.getByRole("option").evaluateAll((options) =>
      options.every((option) => {
        const { left, top, width, height } = option.getBoundingClientRect()

        return [0.1, 0.3, 0.5, 0.7, 0.9].every((share) =>
          option.contains(document.elementFromPoint(left + width * share, top + height / 2))
        )
      })
    )

  // The panel can still be moving to its place.
  await expect.poll(isCovered).toBe(true)
})

describe("searching for one kind", () => {
  it("stays with the kind that someone clicked, until Backspace takes it away", async () => {
    const { page } = await openApp("/library")
    await boxOf(page).click()
    await page.getByRole("button", { name: "Projects" }).click()
    await expect.poll(optionsOf(page)).toBeGreaterThan(6)

    await page.keyboard.type("air")
    await expect.poll(optionsOf(page)).toBe(3)
    expect(await page.getByRole("button", { name: /^Teams/ }).count()).toBe(0)

    for (const _ of "air") {
      await page.keyboard.press("Backspace")
    }

    await expect.poll(optionsOf(page)).toBeGreaterThan(6)
    await page.keyboard.press("Backspace")
    await expect.poll(isShown(page.getByRole("button", { name: "Teams" }))).toBe(true)
  })

  it("goes on with the corrected text after a click on it", async () => {
    const { page } = await openApp("/library")
    await boxOf(page).click()
    await page.keyboard.type("dropdwn")

    await page.getByRole("button", { name: "dropdown", exact: true }).click()

    expect(await boxOf(page).inputValue()).toBe("dropdown")
    await expect.poll(isShown(page.getByRole("group", { name: "Best matches" }))).toBe(true)
  })
})

describe("before someone types", () => {
  it("offers what they opened last, also after they load the page again", async () => {
    const { page, goTo } = await openApp("/projects/teams/booking")
    await page.getByRole("heading", { name: "Booking" }).waitFor()
    await goTo("/library/dialog-default")
    await page.getByRole("heading", { name: "Dialog", level: 1 }).waitFor()
    await goTo("/runs/1042/tabs--vertical")
    await page.getByRole("heading", { name: /Tabs/ }).first().waitFor()

    await goTo("/library")
    await boxOf(page).click()

    const opened = page.getByRole("group", { name: "Opened recently" }).getByRole("option")
    await expect
      .poll(() => opened.allTextContents())
      .toMatchObject([/^Tabsvertical$/, /^DialogComponent$/, /BookingTeam$/].map((name) => expect.stringMatching(name)))

    await opened.last().click()
    await expect.poll(pathOf(page)).toBe("/projects/teams/booking")
  })

  it("starts with the reviews that wait for them, and moves on to what they opened", async () => {
    const { page, goTo } = await openApp("/library/dialog-default")
    await page.getByRole("heading", { name: "Dialog", level: 1 }).waitFor()
    await goTo("/library/slider-default")
    await page.getByRole("heading", { name: "Slider", level: 1 }).waitFor()

    await boxOf(page).click()
    await expect.poll(activeOf(page)).toContain("Refresh dialog and buttons")

    await page.keyboard.press("ArrowUp")
    await expect.poll(activeOf(page)).toBe("DialogComponent")
    await page.keyboard.press("ArrowLeft")
    await expect.poll(activeOf(page)).toBe("SliderComponent")
    await page.keyboard.press("Enter")

    await expect.poll(pathOf(page)).toBe("/library/slider-default")
  })
})

it("doesn’t offer what someone opened in another project at the same address", async () => {
  const demo = createDemoSource()
  let folder = "C:/src/web-ui"

  const { page, goTo } = await openApp("/library/dialog-default", {
    source: { loadProject: async () => ({ ...(await demo.loadProject()), folder }) }
  })

  const opened = page.getByRole("group", { name: "Opened recently" })
  await page.getByRole("heading", { name: "Dialog", level: 1 }).waitFor()
  await boxOf(page).click()
  await expect.poll(isShown(opened)).toBe(true)

  folder = "C:/src/shop"
  await goTo("/library")
  await boxOf(page).click()
  await page.getByRole("group", { name: "Waiting for you" }).waitFor()

  expect(await opened.count()).toBe(0)
})

it("searches again after it failed", async () => {
  let isDown = true

  const { page } = await openApp("/library", {
    source: {
      loadSearchable: async () => {
        if (isDown) {
          throw new Error("Refracto isn’t answering.")
        }

        return createDemoSource().loadSearchable()
      }
    }
  })

  const asked: (string | null)[] = []

  page.on("request", (request) => {
    const url = new URL(request.url())

    if (url.pathname === "/api/search") {
      asked.push(url.searchParams.get("text"))
    }
  })

  await boxOf(page).click()
  await boxOf(page).fill("slider")
  const retry = page.getByRole("button", { name: "Try again" })
  await retry.waitFor()

  isDown = false
  await retry.click()

  await expect.poll(isShown(page.getByRole("option", { name: /^Slider/ }).first())).toBe(true)
  expect(await retry.count()).toBe(0)
  expect(asked).toEqual(["slider", "slider"])
})
