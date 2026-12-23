import { availableParallelism } from "node:os"
import { chromium, type Browser } from "playwright"
import type { CaptureRunner, OperatingSystem } from "../contracts/captureRunner.ts"

const OPERATING_SYSTEMS: Partial<Record<NodeJS.Platform, OperatingSystem>> = {
  darwin: "macos",
  linux: "linux",
  win32: "windows"
}

/** Runs browsers on this machine. */
export function localRunner(options: { workersPerBrowser?: number } = {}): CaptureRunner {
  const { workersPerBrowser = 4 } = options

  return {
    name: "local",
    defaultWorkers: Math.max(1, Math.floor(availableParallelism() / 2)),
    async open({ launchArgs }) {
      const os = OPERATING_SYSTEMS[process.platform]

      if (!os) {
        throw new Error(`Refracto can't capture stories on ${process.platform}. Use Windows, macOS, or Linux.`)
      }

      const browsers: Promise<Browser>[] = []
      let freeSeats = 0
      const onCrash = () => {
        // The next worker to connect gets a new browser.
        freeSeats = 0
      }

      return {
        os,
        connect() {
          if (freeSeats === 0) {
            browsers.push(launchChromium(launchArgs, onCrash))
            freeSeats = workersPerBrowser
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
  }
}

async function launchChromium(launchArgs: readonly string[], onDisconnect: () => void): Promise<Browser> {
  try {
    const browser = await chromium.launch({ args: [...launchArgs] })
    browser.once("disconnected", onDisconnect)

    return browser
  } catch (error) {
    if (error instanceof Error && error.message.includes("Executable doesn't exist")) {
      throw new Error("Chromium isn't installed. Run `pnpm exec playwright install chromium`, then try again.", {
        cause: error
      })
    }

    throw error
  }
}
