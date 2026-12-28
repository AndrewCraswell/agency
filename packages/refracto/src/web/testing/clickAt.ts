import type { CDPSession, Locator } from "playwright"
import { expect } from "vite-plus/test"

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

/**
 * Opens a new tab with a middle click, closes it again, and tells which address it had. It asks Chromium for its tabs,
 * because on a busy computer Playwright sometimes never reports a tab that is open, or keeps saying "about:blank".
 */
export async function openInTab(place: Locator, height?: number): Promise<string> {
  const session = await place.page().context().browser()!.newBrowserCDPSession()
  const known = new Set((await listTabs(session)).map(({ targetId }) => targetId))
  const listNew = async () => (await listTabs(session)).filter(({ targetId }) => !known.has(targetId))
  const listLoaded = async () => (await listNew()).filter(({ url }) => url.startsWith("http"))

  await clickAt(place, { button: "middle", height })
  await expect.poll(listLoaded, { message: "The middle click opens one tab", timeout: 10_000 }).toHaveLength(1)

  const [tab] = await listLoaded()
  const { pathname, search } = new URL(tab!.url)
  await session.send("Target.closeTarget", { targetId: tab!.targetId })
  await session.detach()

  return pathname + search
}

async function listTabs(session: CDPSession) {
  const { targetInfos } = await session.send("Target.getTargets")

  return targetInfos.filter(({ type }) => type === "page")
}
