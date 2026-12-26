import { chromium } from "playwright"
import { expect, it, onTestFinished } from "vite-plus/test"
import { prepareStabilizers } from "./pageStabilizers.ts"
import { serveSite } from "./siteServer.ts"
import { createStepClock } from "./stepTimes.ts"
import { openStoryPage } from "./storyPage.ts"

it("shows the Storybook of this run in a browser that had the last one at the same address", async () => {
  const browser = await chromium.launch()
  onTestFinished(() => browser.close(), 60_000)
  const seen: string[] = []
  let port = 0

  for (const color of ["red", "blue"]) {
    const site = await serveSite(async () => Buffer.from(color), {}, { port })
    port = Number(new URL(site.url).port)

    const story = await openStoryPage({
      browser,
      clock: createStepClock(),
      siteUrl: site.url,
      stabilizers: prepareStabilizers({}),
      timeoutMs: 10_000,
      onSiteFile: () => undefined,
      onExternalRequest: () => () => undefined,
      onUnreachableHost: () => undefined
    })

    const response = await story.page.goto(`${site.url}/theme.css`)
    seen.push(site.url, (await response?.text()) ?? "")
    await story.close()
    await site.close()
  }

  const address = `http://127.0.0.1:${port}`

  expect(seen).toEqual([address, "red", address, "blue"])
})
