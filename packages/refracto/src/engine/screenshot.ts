import type { Page } from "playwright"
import type { Box } from "../contracts/runRecord.ts"
import { SCREENSHOT_OPTIONS } from "./renderingProfile.ts"
import type { ScreenshotSettings } from "./stabilizers/builtIn.ts"

const ATTEMPTS = 3

/**
 * Takes a screenshot of the whole page, or of one part of it. On a busy machine, Chromium sometimes refuses the first
 * request.
 */
export async function takeScreenshot(
  page: Pick<Page, "screenshot">,
  timeoutMs: number,
  settings: ScreenshotSettings = {},
  part?: Box
): Promise<Uint8Array> {
  const clip = part && { x: part[0], y: part[1], width: part[2], height: part[3] }

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await page.screenshot({ ...SCREENSHOT_OPTIONS, ...settings, clip, timeout: timeoutMs })
    } catch (error) {
      const isRefusal = error instanceof Error && error.message.includes("Unable to capture screenshot")

      if (!isRefusal || attempt === ATTEMPTS) {
        throw error
      }
    }
  }
}
