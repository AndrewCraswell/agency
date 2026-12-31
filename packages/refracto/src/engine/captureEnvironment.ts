import type { Browser } from "playwright"
import type { CaptureEnvironment } from "../contracts/baselines.ts"
import type { BrowserName, OperatingSystem } from "../contracts/captureRunner.ts"
import { hashBytes } from "../hash.ts"
import { CONTEXT_OPTIONS } from "./renderingProfile.ts"
import { takeScreenshot } from "./screenshot.ts"

const SCREENSHOT_TIMEOUT_MS = 30_000

const FONT_FAMILIES = ["sans-serif", "serif", "monospace", "cursive", "fantasy", "system-ui"]

const TEST_PAGE = `<!doctype html>
<body style="margin: 20px; background: #fff">
  ${FONT_FAMILIES.map((family) => `<p style="font: 16px ${family}">Hamburgefonstiv 0123 fi Ωж 漢字 🙂</p>`).join("\n")}
  <p style="font: italic 13px sans-serif">Hamburgefonstiv</p>
  <div style="width: 200px; height: 60px; border-radius: 17px; background: linear-gradient(45deg, #f06, #48f);
    box-shadow: 0 6px 20px rgb(0 0 0 / 40%); transform: rotate(3deg)"></div>
</body>`

/** Identifies a capture environment by how it draws a test page, not by what the machine says about itself. */
export async function measureEnvironment(
  browser: Browser,
  os: OperatingSystem,
  browserName: BrowserName
): Promise<CaptureEnvironment> {
  const context = await browser.newContext({ ...CONTEXT_OPTIONS, viewport: { width: 480, height: 480 } })

  try {
    const page = await context.newPage()
    const devTools = browser.browserType().name() === "chromium" ? await context.newCDPSession(page) : null
    await page.setContent(TEST_PAGE)
    await page.evaluate(async (waitForPaint) => {
      await document.fonts.ready

      if (waitForPaint) {
        // The native screenshot paths can otherwise catch the first paint before the fonts settle.
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      }
    }, !devTools)

    const rendering = hashBytes(await takeScreenshot({ page, devTools }, SCREENSHOT_TIMEOUT_MS)).slice(0, 8)
    const browserVersion = browser.version()

    return { id: `${os}-${browserName}-${browserVersion}-${rendering}`, os, browser: browserName, browserVersion }
  } finally {
    await context.close()
  }
}
