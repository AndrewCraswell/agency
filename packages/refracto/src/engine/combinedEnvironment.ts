import type { BrowserEnvironment, CaptureEnvironment } from "../contracts/baselines.ts"
import { browserNames } from "../contracts/captureRunner.ts"
import { hashBytes } from "../hash.ts"

/** Local and distributed captures must identify the same browsers in the same order. */
export function combinedEnvironment(measured: readonly BrowserEnvironment[]): CaptureEnvironment {
  const browsers = measured.toSorted((a, b) => browserNames.indexOf(a.browser) - browserNames.indexOf(b.browser))
  const first = browsers[0]!

  return browsers.length === 1
    ? first
    : {
        ...first,
        id: `${first.os}-browsers-${hashBytes(JSON.stringify(browsers)).slice(0, 16)}`,
        browsers
      }
}
