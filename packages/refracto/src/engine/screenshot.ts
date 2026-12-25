import type { Page } from "playwright"
import { SCREENSHOT_OPTIONS } from "./renderingProfile.ts"
import type { ScreenshotSettings } from "./stabilizers/builtIn.ts"

const ATTEMPTS = 3

/** Takes a screenshot of the whole page. On a busy machine, Chromium sometimes refuses the first request. */
export async function takeScreenshot(
  page: Pick<Page, "screenshot">,
  timeoutMs: number,
  settings: ScreenshotSettings = {}
): Promise<Uint8Array> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await page.screenshot({ ...SCREENSHOT_OPTIONS, ...settings, timeout: timeoutMs })
    } catch (error) {
      const isRefusal = error instanceof Error && error.message.includes("Unable to capture screenshot")

      if (!isRefusal || attempt === ATTEMPTS) {
        throw error
      }
    }
  }
}
