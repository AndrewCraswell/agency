import type { BrowserContextOptions } from "playwright"

/** Changing anything in this file starts a new capture environment, so every image needs approval again. */
export const CHROMIUM_LAUNCH_ARGS: readonly string[] = [
  "--disable-gpu",
  "--disable-lcd-text",
  "--disable-partial-raster",
  "--font-render-hinting=none",
  "--force-color-profile=srgb",
  "--hide-scrollbars"
]

export const CONTEXT_OPTIONS = {
  deviceScaleFactor: 1,
  locale: "en-US",
  reducedMotion: "reduce",
  timezoneId: "UTC"
} satisfies BrowserContextOptions

export const SCREENSHOT_OPTIONS = {
  animations: "disabled",
  caret: "hide",
  fullPage: true,
  scale: "css"
} as const
