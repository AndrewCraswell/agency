import { readFile } from "node:fs/promises"
import { stripTypeScriptTypes } from "node:module"
import { chromium } from "playwright"
import { expect, it, onTestFinished } from "vite-plus/test"
import { readSiteFile, serveSite } from "./engine/siteServer.ts"
import { createFakeStorybook } from "./fixtures/fakeStorybook.ts"
import { openStories } from "./fixtures/openStories.ts"
import { isRefracto } from "./story.ts"

/** Stories that import the real file. A module at such an address can't import anything itself, so it has to stand alone. */
async function createStories(): Promise<Record<string, string>> {
  const code = stripTypeScriptTypes(await readFile(new URL("story.ts", import.meta.url), "utf8"))
  const address = JSON.stringify(`data:text/javascript,${encodeURIComponent(code)}`)

  const intro = `
    const { isRefracto } = await import(${address})
    document.body.innerHTML = "<h1>" + (isRefracto() ? "Still" : "Playing") + "</h1>"`

  return {
    intro,
    framed: `
      const frame = document.createElement("iframe")
      frame.srcdoc = ${JSON.stringify(`<body><script type="module">${intro}</script>`).replaceAll("</script>", "<\\/script>")}
      root.append(frame)`
  }
}

it("tells a story that it is being captured", async () => {
  const { page, capture } = await openStories(await createStories())
  await capture("intro")

  expect(await page.innerText("h1")).toBe("Still")

  await capture("framed")

  expect(await page.frameLocator("iframe").locator("h1").innerText()).toBe("Still")
})

it("is false in a normal Storybook, and without a browser", async () => {
  const build = await createFakeStorybook(await createStories())
  const site = await serveSite((file) => readSiteFile(build, file))
  const browser = await chromium.launch()
  onTestFinished(async () => {
    await browser.close()
    await site.close()
  }, 60_000)
  const page = await browser.newPage()
  await page.goto(new URL("iframe.html?id=intro", site.url).href)

  expect(await page.innerText("h1")).toBe("Playing")
  expect(isRefracto()).toBe(false)
})
