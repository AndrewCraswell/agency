import type { Locator, Page } from "playwright"

interface ClickOptions {
  button?: "left" | "middle"
  /** How far down it is, from 0 at the top to 1. */
  height?: number
}

/** Clicks where someone sees it. A link lies above it, so Playwright's own click would wait for the link to go away. */
export async function clickAt(place: Locator, { button = "left", height = 0.5 }: ClickOptions = {}) {
  await place.scrollIntoViewIfNeeded()
  const box = (await place.boundingBox())!
  await place.page().mouse.click(box.x + box.width / 2, box.y + box.height * height, { button })
}

/** Opens a new tab with a middle click, closes it again, and tells which address it had. */
export async function openInTab(place: Locator, height?: number): Promise<string> {
  const page = place.page()
  await recordClicks(page)
  const opened = page.context().waitForEvent("page", { timeout: 10_000 })

  const [tab] = await Promise.all([
    opened.catch(async () => {
      throw new Error(`No tab opened. ${await describeClick(place)}`)
    }),
    clickAt(place, { button: "middle", height })
  ])

  await tab.waitForFunction(() => location.href !== "about:blank")
  // On a busy computer, Playwright can keep saying "about:blank" for a tab that has loaded. The tab itself knows better.
  const address = await tab.evaluate(() => location.pathname + location.search)
  await tab.close()

  return address
}

/** Notes in the page which link each part of a click reached, and whether something prevented it. */
const recordClicks = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.dataset.clicks = ""

    for (const type of ["mousedown", "mouseup", "auxclick"]) {
      addEventListener(
        type,
        (event) => {
          const target = event.target instanceof Element ? event.target : null
          const link = target?.closest("a")?.getAttribute("href") ?? target?.outerHTML.slice(0, 100)
          document.documentElement.dataset.clicks += `${type}${event.defaultPrevented ? " prevented" : ""}: ${link}; `
        },
        { once: true }
      )
    }
  })

async function describeClick(place: Locator): Promise<string> {
  const page = place.page()
  const session = await page.context().newCDPSession(page)
  const { targetInfos } = await session.send("Target.getTargets")
  const clicks = await page.evaluate(() => `${document.documentElement.dataset.clicks} ${document.visibilityState}`)
  const targets = targetInfos.map(({ type, url }) => `${type} ${url}`).join(", ")

  return `Clicks: ${clicks}. Box: ${JSON.stringify(await place.boundingBox())}. Targets: ${targets}.`
}
