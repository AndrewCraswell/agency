import type { BrowserContextOptions } from "playwright"

/** Changing anything in this file starts a new capture environment, so every image needs approval again. */
export const CHROMIUM_LAUNCH_ARGS: readonly string[] = [
  "--disable-gpu",
  "--disable-lcd-text",
  "--disable-partial-raster",
  // Chromium otherwise picks faster drawing code to suit the processor, and that code rounds colors differently.
  "--disable-skia-runtime-opts",
  "--font-render-hinting=none",
  "--force-color-profile=srgb",
  "--hide-scrollbars",
  // With more threads, a picture that is shown in two sizes is sometimes made smaller from its other size.
  "--num-raster-threads=1"
]

export const CONTEXT_OPTIONS = {
  deviceScaleFactor: 1,
  locale: "en-US",
  reducedMotion: "reduce",
  timezoneId: "UTC"
} satisfies BrowserContextOptions

/** The stabilizers add what holds still the animations and the text cursor. */
export const SCREENSHOT_OPTIONS = {
  // Playwright hides it unless told otherwise, and then the stabilizer for it couldn't be turned off.
  caret: "initial",
  fullPage: true,
  scale: "css"
} as const
