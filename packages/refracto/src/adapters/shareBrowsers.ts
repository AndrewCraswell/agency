import type { Browser } from "playwright"
import type { CaptureSession } from "../contracts/captureRunner.ts"

/** Lets several workers use one browser, and replaces a browser that crashes. For runners to build a session from. */
export function shareBrowsers(options: {
  workersPerBrowser: number
  launch(): Promise<Browser>
}): Pick<CaptureSession, "close" | "connect"> {
  const browsers: Promise<Browser>[] = []
  let freeSeats = 0

  async function launch(): Promise<Browser> {
    const browser = await options.launch()
    browser.once("disconnected", () => {
      // The next worker to connect gets a new browser.
      freeSeats = 0
    })

    return browser
  }

  return {
    connect() {
      if (freeSeats === 0) {
        browsers.push(launch())
        freeSeats = options.workersPerBrowser
      }

      freeSeats -= 1

      return browsers.at(-1)!
    },
    async close() {
      const opened = await Promise.allSettled(browsers)
      await Promise.all(opened.map((result) => (result.status === "fulfilled" ? result.value.close() : undefined)))
    }
  }
}
