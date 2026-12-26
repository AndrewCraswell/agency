import { chromium, type Browser } from "playwright"
import { afterEach, expect, it } from "vite-plus/test"
import { FEATURES_ARG } from "./browserSession.ts"

const browsers: Browser[] = []

afterEach(async () => {
  await Promise.all(browsers.splice(0).map((browser) => browser.close()))
})

/** Returns what a browser turns on, by asking the browser itself. */
async function readFeatures(args: string[]): Promise<string[]> {
  const browser = await chromium.launch({ args: ["--enable-automation", ...args] })
  browsers.push(browser)
  const devTools = await browser.newBrowserCDPSession()
  const { arguments: all } = await devTools.send("Browser.getBrowserCommandLine")
  const lists = all.filter((arg) => arg.startsWith("--enable-features="))

  return lists.at(-1)?.replace("--enable-features=", "").split(",") ?? []
}

it("keeps every feature that Playwright turns on", async () => {
  const [before, now] = await Promise.all([readFeatures([]), readFeatures([FEATURES_ARG])])

  expect(before).not.toEqual([])
  expect(now).toEqual(expect.arrayContaining(before))
  expect(now.join()).toContain("MemoryCacheStrongReference")
})
