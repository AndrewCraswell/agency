import type { CaptureEnvironment } from "../contracts/baselines.ts"
import type { BrowserName, CaptureRunner, CaptureSession } from "../contracts/captureRunner.ts"
import { measureEnvironment } from "./captureEnvironment.ts"
import { CHROMIUM_LAUNCH_ARGS } from "./renderingProfile.ts"

const BROWSER: BrowserName = "chromium"

/** Starts the first browser, and finds out how it draws. */
export async function openSession(
  runner: CaptureRunner
): Promise<{ session: CaptureSession; environment: CaptureEnvironment }> {
  const session = await runner.open({ browser: BROWSER, launchArgs: CHROMIUM_LAUNCH_ARGS })

  try {
    return { session, environment: await measureEnvironment(await session.connect(), session.os, BROWSER) }
  } catch (error) {
    await session.close()
    throw error
  }
}
