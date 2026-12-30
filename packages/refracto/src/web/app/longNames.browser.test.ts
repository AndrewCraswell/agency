import { limitAsync } from "es-toolkit"
import type { Page } from "playwright"
import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../demo/createDemoSource.ts"
import { prepareApp } from "../testing/prepareApp.ts"
import { withLongNames } from "../testing/sources.ts"

const PAGES = [
  "/projects",
  "/projects/teams/design-systems",
  "/projects/new",
  "/runs",
  "/runs/1042?comments=open",
  "/runs/900/first-pictures",
  "/runs/900/first-pictures?show=broken",
  "/library",
  "/library?layout=list",
  "/library/button-primary",
  "/library/button-primary?tab=history",
  "/library/button-primary?tab=accessibility",
  "/accessibility",
  "/accessibility/contrast",
  "/team",
  "/team?tab=teams",
  "/settings?tab=project"
]

const PAGES_AT_ONCE = 5
const openApp = prepareApp()

it.each([1050, 1211])("shows long names in full on every page when the window is %i pixels wide", async (width) => {
  const demo = createDemoSource()
  const { page } = await openApp("/runs", { source: { ...demo, ...withLongNames(demo) }, width })
  const { origin } = new URL(page.url())

  const cut = await Promise.all(
    PAGES.map(
      limitAsync(async (url: string) => {
        const tab = await page.context().newPage()
        await tab.goto(origin + url)
        await tab.getByRole("heading", { level: 1 }).waitFor()
        await expect.poll(() => tab.locator(".fui-Skeleton").count(), { timeout: 10_000 }).toBe(0)
        await tab.waitForLoadState("networkidle")
        const names = await findCutNames(tab)
        await tab.close()

        return names.map((name) => `${url}: ${name}`)
      }, PAGES_AT_ONCE)
    )
  )

  expect(cut.flat()).toEqual([])
})

/** The bars above a picture and at the top of a run have room for one line. A comment only shows how it starts. */
async function findCutNames(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("#root *")].flatMap((element) => {
      const { textOverflow, webkitLineClamp } = getComputedStyle(element)
      const isBar = element.closest("[data-part=story-header], h1 button") !== null
      const isComment = element.closest("[aria-label=Comments]") !== null
      const endsEarly = textOverflow === "ellipsis" && element.scrollWidth > element.clientWidth
      const hidesLines = webkitLineClamp !== "none" && element.scrollHeight > element.clientHeight

      return (endsEarly && !isBar) || (hidesLines && !isComment) ? [element.textContent] : []
    })
  )
}
