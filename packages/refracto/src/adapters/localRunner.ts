import { release, version } from "node:os"
import { chromium, type Browser } from "playwright"
import type { CaptureRunner, OperatingSystem } from "../contracts/captureRunner.ts"
import { hashCode } from "../hash.ts"
import { countWorkers } from "./countWorkers.ts"
import { shareBrowsers } from "./shareBrowsers.ts"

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
    defaultWorkers: countWorkers(),
    async open({ launchArgs }) {
      const os = OPERATING_SYSTEMS[process.platform]

      if (!os) {
        throw new Error(`Refracto can't capture stories on ${process.platform}. Use Windows, macOS, or Linux.`)
      }

      // GitHub says which version of its machines this is. A new one can bring other fonts.
      const system = [version(), release(), process.arch, process.env.ImageVersion ?? ""]

      return {
        os,
        rendererId: [...system, await hashCode(import.meta.dirname)].join(" "),
        ...shareBrowsers({ workersPerBrowser, launch: () => launchChromium(launchArgs) })
      }
    }
  }
}

async function launchChromium(launchArgs: readonly string[]): Promise<Browser> {
  try {
    return await chromium.launch({ args: [...launchArgs] })
  } catch (error) {
    if (error instanceof Error && error.message.includes("Executable doesn't exist")) {
      throw new Error("Chromium isn't installed. Run `pnpm exec playwright install chromium`, then try again.", {
        cause: error
      })
    }

    throw error
  }
}
