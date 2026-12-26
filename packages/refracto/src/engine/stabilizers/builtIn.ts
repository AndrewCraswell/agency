import type { Stabilizer } from "../../contracts/stabilizer.ts"

/** What holds still only while a picture is taken. */
export interface ScreenshotSettings {
  animations?: "disabled"
  caret?: "hide"
}

/** One of Refracto's own stabilizers. It can leave a part of its work to the moment of the picture. */
export interface BuiltInStabilizer extends Stabilizer {
  screenshot?: ScreenshotSettings
}
