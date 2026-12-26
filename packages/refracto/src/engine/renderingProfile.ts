import type { BrowserContextOptions } from "playwright"

/** Changing anything in this file starts a new capture environment, so every image needs approval again. */
/** Playwright sets these itself. Chromium only listens to the last list, so they have to be part of ours. */
const PLAYWRIGHT_BLINK_SETTINGS = [
  "primaryHoverType=2",
  "availableHoverTypes=2",
  "primaryPointerType=4",
  "availablePointerTypes=4"
]

export const CHROMIUM_LAUNCH_ARGS: readonly string[] = [
  // Draws what is outside the window, too, so that a picture of a tall page doesn't need another window. See `takeScreenshot`.
  `--blink-settings=${[...PLAYWRIGHT_BLINK_SETTINGS, "mainFrameClipsContent=false", "imageAnimationPolicy=2"].join(",")}`,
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
