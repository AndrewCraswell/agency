import type { CaptureEnvironment } from "../contracts/baselines.ts"
import type { BrowserName, CaptureRunner, CaptureSession } from "../contracts/captureRunner.ts"
import { hashBytes } from "../hash.ts"
import { measureEnvironment } from "./captureEnvironment.ts"
import { CHROMIUM_LAUNCH_ARGS } from "./renderingProfile.ts"

const MB = 1024 ** 2

/**
 * Playwright turns these on itself, the second one only in newer versions. Chromium only listens to the last list, so they
 * have to be part of ours.
 */
const PLAYWRIGHT_FEATURES = ["CDPScreenshotNewSurface", "SkipListAccountsWithoutGaiaCookies"]

/**
 * How much code a page keeps from one story to the next. On Linux, Chromium forgets every file above 3 MB, and then reads
 * and compiles it again for each story. These are the limits that it has on Windows and macOS.
 */
export const FEATURES_ARG = `--enable-features=${[
  ...PLAYWRIGHT_FEATURES,
  [
    "MemoryCacheStrongReference:memory_cache_strong_ref_total_size_threshold",
    200 * MB,
    "memory_cache_strong_ref_resource_size_threshold",
    100 * MB
  ].join("/")
].join(",")}`

/** Starts the first browser, and finds out how it draws. */
async function openSession(
  runner: CaptureRunner,
  browser: BrowserName
): Promise<{ session: CaptureSession; environment: CaptureEnvironment }> {
  const launchArgs = browser === "chromium" || browser === "edge" ? [...CHROMIUM_LAUNCH_ARGS, FEATURES_ARG] : []
  const session = await runner.open({ browser, launchArgs })

  try {
    return { session, environment: await measureEnvironment(await session.connect(), session.os, browser) }
  } catch (error) {
    await session.close()
    throw error
  }
}

export interface BrowserSessions {
  forBrowser(browser: BrowserName): CaptureSession
  close(this: void): Promise<void>
}

/** One queue serves all browsers. Start only those the modes use and measure them concurrently. */
export async function openBrowsers(runner: CaptureRunner, names: readonly BrowserName[]) {
  const opened = await Promise.allSettled(names.map((name) => openSession(runner, name)))
  const ready = opened.flatMap((item) => (item.status === "fulfilled" ? [item.value] : []))

  const close = async () => {
    await Promise.all(ready.map(({ session }) => session.close()))
  }

  const failure = opened.find((item) => item.status === "rejected")

  if (failure) {
    await close()
    throw failure.reason
  }

  const browsers = ready.map(({ environment }) => environment)
  const first = browsers[0]!

  const environment: CaptureEnvironment =
    browsers.length === 1
      ? first
      : {
          ...first,
          id: `${first.os}-browsers-${hashBytes(JSON.stringify(browsers)).slice(0, 16)}`,
          browsers
        }

  const sessions: BrowserSessions = {
    forBrowser(browser) {
      const found = ready.find((item) => item.environment.browser === browser)

      if (!found) {
        throw new Error(`This machine hasn't started ${browser}.`)
      }

      return found.session
    },
    close
  }

  const ids = ready.map(({ session }) => session.rendererId)
  const rendererId = ids.every(Boolean) ? [...new Set(ids)].join(" ") : null

  return { sessions, environment, rendererId }
}
