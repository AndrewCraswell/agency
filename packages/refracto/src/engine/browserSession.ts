import type { CaptureEnvironment } from "../contracts/baselines.ts"
import type { BrowserName, CaptureRunner, CaptureSession } from "../contracts/captureRunner.ts"
import { measureEnvironment } from "./captureEnvironment.ts"
import { CHROMIUM_LAUNCH_ARGS } from "./renderingProfile.ts"

const BROWSER: BrowserName = "chromium"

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
export async function openSession(
  runner: CaptureRunner
): Promise<{ session: CaptureSession; environment: CaptureEnvironment }> {
  const session = await runner.open({ browser: BROWSER, launchArgs: [...CHROMIUM_LAUNCH_ARGS, FEATURES_ARG] })

  try {
    return { session, environment: await measureEnvironment(await session.connect(), session.os, BROWSER) }
  } catch (error) {
    await session.close()
    throw error
  }
}
