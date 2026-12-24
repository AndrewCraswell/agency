import type { PageScreenshotOptions } from "playwright"
import type { Stabilizer } from "../../contracts/stabilizer.ts"

/** What Playwright itself holds still while it takes a picture. */
export type ScreenshotSettings = Pick<PageScreenshotOptions, "animations" | "caret">

/** One of Refracto's own stabilizers. It can leave a part of its work to Playwright. */
export interface BuiltInStabilizer extends Stabilizer {
  screenshot?: ScreenshotSettings
}
