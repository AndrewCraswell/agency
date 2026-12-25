import { describe, expect, it } from "vite-plus/test"
import type { CaptureRunner } from "../contracts/captureRunner.ts"
import { CHROMIUM_LAUNCH_ARGS } from "../engine/renderingProfile.ts"

/** Checks the promises that every capture runner makes. This starts real browsers. */
export function testCaptureRunner(name: string, runner: CaptureRunner): void {
  describe(`${name} as a capture runner`, () => {
    it("gives each worker a browser that can open pages, and closes them all", async () => {
      const session = await runner.open({ browser: "chromium", launchArgs: CHROMIUM_LAUNCH_ARGS })
      const browsers = await Promise.all([session.connect(), session.connect(), session.connect()])

      const titles = await Promise.all(
        browsers.map(async (browser, index) => {
          const page = await browser.newPage()
          await page.setContent(`<title>Worker ${index}</title>`)

          return page.title()
        })
      )

      await session.close()

      expect(titles).toEqual(["Worker 0", "Worker 1", "Worker 2"])
      expect(["windows", "linux", "macos"]).toContain(session.os)
      expect(browsers.some((browser) => browser.isConnected())).toBe(false)
    })

    it("supplies a working browser after one crashes", async () => {
      const session = await runner.open({ browser: "chromium", launchArgs: CHROMIUM_LAUNCH_ARGS })
      const crashed = await session.connect()
      await crashed.close()
      const replacement = await session.connect()
      const isConnected = replacement.isConnected()
      await session.close()

      expect(isConnected).toBe(true)
    })

    it("identifies what draws in the same way each time", async () => {
      const sessions = [
        await runner.open({ browser: "chromium", launchArgs: CHROMIUM_LAUNCH_ARGS }),
        await runner.open({ browser: "chromium", launchArgs: CHROMIUM_LAUNCH_ARGS })
      ] as const

      await Promise.all(sessions.map((session) => session.close()))

      expect(sessions[0].rendererId).toBe(sessions[1].rendererId)
    })
  })
}
