import type { Locator } from "playwright"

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
  const context = place.page().context()
  const [tab] = await Promise.all([context.waitForEvent("page"), clickAt(place, { button: "middle", height })])
  await tab.waitForFunction(() => location.href !== "about:blank")
  // On a busy computer, Playwright can keep saying "about:blank" for a tab that has loaded. The tab itself knows better.
  const address = await tab.evaluate(() => location.pathname + location.search)
  await tab.close()

  return address
}
