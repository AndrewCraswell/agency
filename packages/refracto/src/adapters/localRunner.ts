import { chromium, firefox, webkit, type Browser } from "playwright"
import { browserLabels } from "../contracts/browserModes.ts"
import type { BrowserName, CaptureRunner, OperatingSystem } from "../contracts/captureRunner.ts"
import { countWorkers } from "./countWorkers.ts"
import { shareBrowsers } from "./shareBrowsers.ts"

const OPERATING_SYSTEMS: Partial<Record<NodeJS.Platform, OperatingSystem>> = {
  darwin: "macos",
  linux: "linux",
  win32: "windows"
}

/**
 * Runs browsers on this machine. It has no `rendererId`, because nothing shows all that decides how they draw. Someone can
 * install a font at any time, for example.
 */
export function localRunner(options: { workersPerBrowser?: number } = {}): CaptureRunner {
  const { workersPerBrowser = 4 } = options

  return {
    name: "local",
    defaultWorkers: countWorkers(),
    async open({ browser, launchArgs }) {
      const os = OPERATING_SYSTEMS[process.platform]

      if (!os) {
        throw new Error(`Refracto can't capture stories on ${process.platform}. Use Windows, macOS, or Linux.`)
      }

      return { os, ...shareBrowsers({ workersPerBrowser, launch: () => launchBrowser(browser, launchArgs) }) }
    }
  }
}

async function launchBrowser(name: BrowserName, launchArgs: readonly string[]): Promise<Browser> {
  try {
    if (name === "firefox") {
      return await firefox.launch()
    }

    if (name === "webkit") {
      return await webkit.launch()
    }

    return await chromium.launch({ args: [...launchArgs], ...(name === "edge" && { channel: "msedge" }) })
  } catch (error) {
    if (error instanceof Error && /Executable doesn't exist|distribution 'msedge' is not found/.test(error.message)) {
      const browser = name === "edge" ? "Microsoft Edge" : browserLabels[name]
      const help = name === "edge" ? "Install Microsoft Edge" : `Run \`pnpm exec playwright install ${name}\``

      throw new Error(`${browser} isn't installed. ${help}, then try again.`, {
        cause: error
      })
    }

    throw error
  }
}
